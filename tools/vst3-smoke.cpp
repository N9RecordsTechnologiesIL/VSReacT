// Optional Windows x64 smoke host for the VSReacT example VST3 bundles.
// From an x64 Native Tools prompt, point /I at JUCE's VST3_SDK directory:
// cl /std:c++17 /EHsc /DRELEASE /I"%VST3_SDK%" tools\vst3-smoke.cpp user32.lib ole32.lib
// vst3-smoke.exe "path\to\VSReacT Showcase.vst3"
// Loads code into this process. Only run against trusted local builds.

#define NOMINMAX
#include <windows.h>
#include <pluginterfaces/base/ipluginbase.h>
#include <pluginterfaces/gui/iplugview.h>
#include <pluginterfaces/vst/ivstaudioprocessor.h>
#include <pluginterfaces/vst/ivsteditcontroller.h>
#include <pluginterfaces/vst/ivstmessage.h>
#include <pluginterfaces/vst/ivstparameterchanges.h>

#include <algorithm>
#include <cmath>
#include <cstring>
#include <filesystem>
#include <iostream>
#include <stdexcept>
#include <thread>

namespace
{
using namespace Steinberg;
using namespace Steinberg::Vst;

void check (bool ok, const char* what)
{
    if (! ok)
        throw std::runtime_error (what);
}

template <typename Fn> struct OnExit
{
    Fn fn;
    ~OnExit() { fn(); }
};
template <typename Fn> OnExit (Fn) -> OnExit<Fn>;

template <typename T>
IPtr<T> instance (IPluginFactory* factory, const TUID cid, const TUID iid)
{
    void* ptr = nullptr;
    check (factory->createInstance (cid, iid, &ptr) == kResultOk && ptr, "createInstance");
    return owned (static_cast<T*> (ptr));
}

template <typename T>
IPtr<T> query (FUnknown* object, const TUID iid)
{
    void* ptr = nullptr;
    check (object->queryInterface (iid, &ptr) == kResultOk && ptr, "queryInterface");
    return owned (static_cast<T*> (ptr));
}

// The host owns this single immutable queue for the duration of process().
struct Automation final : IParameterChanges, IParamValueQueue
{
    ParamID id;
    ParamValue value;
    Automation (ParamID param, ParamValue target) : id (param), value (target) {}
    tresult PLUGIN_API queryInterface (const TUID iid, void** out) override
    {
        if (! std::memcmp (iid, IParameterChanges_iid, 16) || ! std::memcmp (iid, FUnknown_iid, 16))
            *out = static_cast<IParameterChanges*> (this);
        else if (! std::memcmp (iid, IParamValueQueue_iid, 16))
            *out = static_cast<IParamValueQueue*> (this);
        else
        {
            *out = nullptr;
            return kNoInterface;
        }
        return kResultOk;
    }
    uint32 PLUGIN_API addRef() override { return 1; }
    uint32 PLUGIN_API release() override { return 1; }
    int32 PLUGIN_API getParameterCount() override { return 1; }
    IParamValueQueue* PLUGIN_API getParameterData (int32 i) override { return i == 0 ? this : nullptr; }
    IParamValueQueue* PLUGIN_API addParameterData (const ParamID&, int32&) override { return nullptr; }
    ParamID PLUGIN_API getParameterId() override { return id; }
    int32 PLUGIN_API getPointCount() override { return 1; }
    tresult PLUGIN_API getPoint (int32 i, int32& offset, ParamValue& result) override
    {
        offset = 0;
        result = value;
        return i == 0 ? kResultOk : kInvalidArgument;
    }
    tresult PLUGIN_API addPoint (int32, ParamValue, int32&) override { return kNotImplemented; }
};

constexpr int blockSize = 128;
struct Stereo
{
    float samples[2][blockSize] {};
    float* channels[2] { samples[0], samples[1] };
    AudioBusBuffers bus;
    Stereo() { bus.numChannels = 2; bus.channelBuffers32 = channels; }
};

void testAudio (IComponent* component, IEditController* controller)
{
    auto processor = query<IAudioProcessor> (component, IAudioProcessor_iid);
    const auto inputs = component->getBusCount (kAudio, kInput);
    check (inputs <= 1 && component->getBusCount (kAudio, kOutput) == 1, "expected at most one stereo bus per direction");
    for (auto dir : { kInput, kOutput })
    {
        if (dir == kInput && ! inputs) continue;
        BusInfo bus {};
        check (component->getBusInfo (kAudio, dir, 0, bus) == kResultOk && bus.channelCount == 2, "stereo bus");
        check (component->activateBus (kAudio, dir, 0, true) == kResultOk, "activateBus");
    }
    ProcessSetup setup { kRealtime, kSample32, blockSize, 48000.0 };
    check (processor->setupProcessing (setup) == kResultOk, "setupProcessing");
    check (component->setActive (true) == kResultOk, "activate");
    OnExit deactivate { [&] { component->setActive (false); } };

    ParameterInfo param {};
    int index = 0;
    for (; index < controller->getParameterCount(); ++index)
        if (controller->getParameterInfo (index, param) == kResultOk
            && (param.flags & ParameterInfo::kCanAutomate)
            && !(param.flags & (ParameterInfo::kIsBypass | ParameterInfo::kIsReadOnly | ParameterInfo::kIsProgramChange)))
            break;
    check (index < controller->getParameterCount(), "no automatable parameter");
    const auto before = controller->getParamNormalized (param.id);
    const double target = before > 0.5 ? 0.0 : 1.0;
    Automation automation (param.id, target);

    Stereo in, out;
    for (auto& channel : in.samples)
        std::fill_n (channel, blockSize, 0.25f);
    ProcessData data;
    data.numSamples = blockSize;
    data.numInputs = inputs;
    data.inputs = inputs ? &in.bus : nullptr;
    data.numOutputs = 1;
    data.outputs = &out.bus;
    check (processor->setProcessing (true) == kResultOk, "setProcessing");
    OnExit stop { [&] { processor->setProcessing (false); } };
    const auto process = [&]
    {
        tresult result = kResultFalse;
        std::thread audio ([&] { result = processor->process (data); });
        audio.join();
        check (result == kResultOk, "process");
        float peak = 0;
        for (const auto& channel : out.samples)
            for (auto sample : channel)
            {
                check (std::isfinite (sample), "non-finite output");
                peak = std::max (peak, std::abs (sample));
            }
        return peak;
    };

    const auto first = process();
    data.inputParameterChanges = &automation;
    out.bus.silenceFlags = 0;
    const auto second = process();
    check (controller->setParamNormalized (param.id, target) == kResultOk, "setParamNormalized");
    const auto after = controller->getParamNormalized (param.id);
    check (std::abs (target - after) < 1.0e-5, "parameter readback");
    std::cout << " 48kHz stereo peaks=" << first << "," << second << " param=" << param.id
              << " " << before << "->" << after << std::endl;
    // The Gain and Showcase builds share the same unsmoothed -60..6 dB gain stage.
    if (inputs && ! std::memcmp (param.title, u"Gain", sizeof (u"Gain")) && target == 0)
        check (std::abs (first - 0.25f) < 1.0e-4f && second < 1.0e-6f, "gain attenuation");
}

void exercise (IPluginFactory* factory, const PClassInfo& info)
{
    auto component = instance<IComponent> (factory, info.cid, IComponent_iid);
    check (component->initialize (nullptr) == kResultOk, "initialize component");
    OnExit endComponent { [&] { component->terminate(); } };
    TUID cid {};
    check (component->getControllerClassId (cid) == kResultOk, "getControllerClassId");
    auto controller = instance<IEditController> (factory, cid, IEditController_iid);
    check (controller->initialize (nullptr) == kResultOk, "initialize controller");
    OnExit endController { [&] { controller->terminate(); } };
    auto a = query<IConnectionPoint> (component, IConnectionPoint_iid);
    auto b = query<IConnectionPoint> (controller, IConnectionPoint_iid);
    check (a->connect (b) == kResultOk, "connect component");
    OnExit disconnectA { [&] { a->disconnect (b); } };
    check (b->connect (a) == kResultOk, "connect controller");
    OnExit disconnectB { [&] { b->disconnect (a); } };

    std::cout << info.name << " parameters=" << controller->getParameterCount() << std::endl;
    for (int pass = 0; pass < 2; ++pass)
    {
        auto view = owned (controller->createView (ViewType::kEditor));
        ViewRect rect {};
        check (view && view->getSize (&rect) == kResultOk && rect.getWidth() > 0 && rect.getHeight() > 0, "editor size");
        auto window = CreateWindowExW (WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"STATIC", L"VSReacT smoke",
                                       WS_POPUP, 0, 0, rect.getWidth(), rect.getHeight(),
                                       nullptr, nullptr, GetModuleHandleW (nullptr), nullptr);
        check (window != nullptr, "hidden parent");
        OnExit destroy { [&] { DestroyWindow (window); } };
        check (view->attached (window, kPlatformTypeHWND) == kResultOk, "attach");
        OnExit detach { [&] { view->removed(); } };
        check (GetWindow (window, GW_CHILD) != nullptr, "missing native child window");
        std::cout << " editor " << pass + 1 << " " << rect.getWidth() << "x" << rect.getHeight() << std::endl;
        if (pass == 0)
            testAudio (component, controller);

        const auto end = GetTickCount64() + 100;
        do
        {
            MSG msg {};
            while (PeekMessageW (&msg, nullptr, 0, 0, PM_REMOVE))
            {
                TranslateMessage (&msg);
                DispatchMessageW (&msg);
            }
            MsgWaitForMultipleObjects (0, nullptr, FALSE, 5, QS_ALLINPUT);
        } while (GetTickCount64() < end);
    }
}
}

int wmain (int argc, wchar_t** argv)
try
{
    check (argc == 2, "pass a .vst3 bundle path");
    auto file = std::filesystem::absolute (argv[1]);
    if (std::filesystem::is_directory (file))
        file = file / "Contents" / "x86_64-win" / file.filename();
    check (SUCCEEDED (CoInitializeEx (nullptr, COINIT_APARTMENTTHREADED)), "COM initialization");
    OnExit com { [] { CoUninitialize(); } };
    const auto module = LoadLibraryW (file.c_str());
    check (module != nullptr, "load VST3 module");
    OnExit unload { [&] { FreeLibrary (module); } };
    auto init = reinterpret_cast<bool (*)()> (GetProcAddress (module, "InitDll"));
    auto exitModule = reinterpret_cast<bool (*)()> (GetProcAddress (module, "ExitDll"));
    auto getFactory = reinterpret_cast<IPluginFactory* (PLUGIN_API*)()> (GetProcAddress (module, "GetPluginFactory"));
    check (init && exitModule && getFactory && init(), "initialize module");
    OnExit shutdown { [&] { exitModule(); } };
    auto factory = owned (getFactory());
    check (factory != nullptr, "factory");
    for (int i = 0; i < factory->countClasses(); ++i)
    {
        PClassInfo info {};
        if (factory->getClassInfo (i, &info) == kResultOk && ! std::strcmp (info.category, kVstAudioEffectClass))
        {
            exercise (factory, info);
            return 0;
        }
    }
    throw std::runtime_error ("no audio class");
}
catch (const std::exception& error)
{
    std::cerr << "VST3 smoke failed at " << error.what() << std::endl;
    return 1;
}
