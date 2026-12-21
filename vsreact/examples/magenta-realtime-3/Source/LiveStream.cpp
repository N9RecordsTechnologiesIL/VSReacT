#include "LiveStream.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <stdexcept>

#if MRT3_LIVE_STRETCH
#include <signalsmith-stretch/signalsmith-stretch.h>
#endif

namespace mrt
{
namespace
{
constexpr int streamFrameSamples = MRT3_LIVE_STRETCH ? 5 * frameSamples / 2 : frameSamples;
constexpr double prefillSeconds = MRT3_LIVE_STRETCH ? 0.38 : 0.075;
constexpr double inputBacklogSeconds = MRT3_LIVE_STRETCH ? 0.6 : 0.4;

juce::File findDefaultModel()
{
    const auto overridePath = juce::SystemStats::getEnvironmentVariable ("VSREACT_MRT3_MODEL", {});
    if (juce::File::isAbsolutePath (overridePath))
        return juce::File (overridePath);

#if MRT3_MLX
    const auto homePath = juce::SystemStats::getEnvironmentVariable ("MAGENTA_HOME", {});
    const auto home = juce::File::isAbsolutePath (homePath) ? juce::File (homePath)
        : juce::File::getSpecialLocation (juce::File::userDocumentsDirectory).getChildFile ("Magenta");
    const auto official = home.getChildFile ("magenta-rt-v3/models/mrt3_base/mrt3_base.mlxfn");
    if (official.existsAsFile())
        return official;
#endif
    return {};
}

juce::String backendName (const juce::String& path)
{
    if (path.endsWithIgnoreCase (".mlxfn")) return "MLX";
    if (path.endsWithIgnoreCase (".gguf"))  return MRT3_LIVE_STRETCH ? "GGUF / Live stretch" : "GGUF";
#if MRT3_MLX && MRT3_GGUF
    return "MLX / GGUF";
#elif MRT3_MLX
    return "MLX";
#elif MRT3_GGUF
    return "GGUF";
#else
    return "Runtime unavailable";
#endif
}

std::unique_ptr<Model> openModel (const juce::String& path)
{
    if (! juce::File::isAbsolutePath (path))
        throw std::runtime_error ("Choose a Magenta RealTime 3 model file first.");

    const juce::File file (path);
    if (! file.existsAsFile())
        throw std::runtime_error ("The model file could not be found. Choose its current location.");

#if MRT3_MLX
    if (file.hasFileExtension ("mlxfn")) return loadMlxModel (file);
#endif
#if MRT3_GGUF
    if (file.hasFileExtension ("gguf")) return loadGgufModel (file);
#endif
    throw std::runtime_error ("This plugin build does not support the selected model format.");
}

// JUCE's streaming interpolators keep history across inference frames. Retaining the
// unconsumed input also keeps the sample clock continuous at fractional ratios.
class RateConverter
{
public:
    explicit RateConverter (double inputPerOutput)
        : ratio (inputPerOutput),
          left (size_t (std::ceil (streamFrameSamples * std::max (1.0, ratio))) + 8),
          right (left.size())
    {
    }

    int needed (int frames) const
    {
        return std::max (0, (ratio == 1.0 ? frames : int (std::ceil (ratio * frames)) + 1) - used);
    }

    int available() const
    {
        return ratio == 1.0 ? used : int (std::floor (std::max (0, used - 1) / ratio));
    }

    float* writeLeft()  { return left.data() + used; }
    float* writeRight() { return right.data() + used; }
    void commit (int count) { used += count; }

    int read (float* outLeft, float* outRight, int count)
    {
        int consumed = count;
        if (ratio == 1.0)
        {
            std::copy_n (left.data(), count, outLeft);
            std::copy_n (right.data(), count, outRight);
        }
        else
        {
            consumed = leftMatcher.process (ratio, left.data(), outLeft, count);
            const int rightConsumed = rightMatcher.process (ratio, right.data(), outRight, count);
            jassert (rightConsumed == consumed && consumed <= used);
            juce::ignoreUnused (rightConsumed);
        }

        used -= consumed;
        std::memmove (left.data(), left.data() + consumed, size_t (used) * sizeof (float));
        std::memmove (right.data(), right.data() + consumed, size_t (used) * sizeof (float));
        return count;
    }

private:
    double ratio;
    std::vector<float> left, right;
    int used = 0;
    juce::WindowedSincInterpolator leftMatcher, rightMatcher;
};

float sanitize (float value) { return std::isfinite (value) ? value : 0.0f; }

#if MRT3_LIVE_STRETCH
// Each model frame covers a longer slice of host audio. Compress the input in time
// before conditioning MRT3, then undo that time scaling on the accompaniment.
class LiveTimeStretch
{
public:
    LiveTimeStretch()
    {
        compressor.configure (2, 4096, 1024);
        expander.configure (2, 4096, 1024);
    }

    void read (RateConverter& input, StereoFrame& frame)
    {
        input.read (left.data(), right.data(), streamFrameSamples);
        std::transform (left.begin(), left.end(), left.begin(), sanitize);
        std::transform (right.begin(), right.end(), right.begin(), sanitize);
        const float* source[] { left.data(), right.data() };
        float* destination[] { frame.left.data(), frame.right.data() };
        compressor.process (source, streamFrameSamples, destination, frameSamples);
    }

    void write (StereoFrame& frame, RateConverter& output)
    {
        std::transform (frame.left.begin(), frame.left.end(), frame.left.begin(), sanitize);
        std::transform (frame.right.begin(), frame.right.end(), frame.right.begin(), sanitize);
        const float* source[] { frame.left.data(), frame.right.data() };
        float* destination[] { output.writeLeft(), output.writeRight() };
        expander.process (source, frameSamples, destination, streamFrameSamples);
    }

private:
    signalsmith::stretch::SignalsmithStretch<float> compressor { 0 }, expander { 1 };
    std::array<float, streamFrameSamples> left {}, right {};
};
#endif
}

void LiveStream::Queue::write (const float* left, const float* right, int count, std::uint32_t epoch) noexcept
{
    int first, size1, second, size2;
    fifo.prepareToWrite (count, first, size1, second, size2);
    const auto copy = [&] (int position, int size, int offset)
    {
        for (int i = 0; i < size; ++i)
            data[size_t (position + i)] = { left[offset + i], right[offset + i], epoch };
    };
    copy (first, size1, 0);
    copy (second, size2, size1);
    fifo.finishedWrite (size1 + size2);
}

int LiveStream::Queue::read (float* left, float* right, int count) noexcept
{
    int first, size1, second, size2;
    fifo.prepareToRead (count, first, size1, second, size2);
    const auto copy = [&] (int position, int size, int offset)
    {
        for (int i = 0; i < size; ++i)
        {
            const auto& sample = data[size_t (position + i)];
            left[offset + i] = sample.left;
            right[offset + i] = sample.right;
        }
    };
    copy (first, size1, 0);
    copy (second, size2, size1);
    fifo.finishedRead (size1 + size2);
    return size1 + size2;
}

LiveStream::Sample LiveStream::Queue::pop() noexcept
{
    int first, size1, second, size2;
    fifo.prepareToRead (1, first, size1, second, size2);
    if (size1 + size2 == 0)
        return {};

    const Sample sample = data[size_t (size1 != 0 ? first : second)];
    fifo.finishedRead (1);
    return sample;
}

void LiveStream::Queue::discard() noexcept
{
    fifo.finishedRead (ready());
}

void LiveStream::Queue::discardBefore (std::uint32_t epoch) noexcept
{
    int first, size1, second, size2;
    fifo.prepareToRead (ready(), first, size1, second, size2);
    int stale = 0;
    while (stale < size1 && data[size_t (first + stale)].epoch != epoch)
        ++stale;

    if (stale == size1)
        while (stale - size1 < size2 && data[size_t (second + stale - size1)].epoch != epoch)
            ++stale;

    fifo.finishedRead (stale);
}

LiveStream::LiveStream (ControlReader reader) : readControls (std::move (reader))
{
    session.modelPath = findDefaultModel().getFullPathName();
    worker = std::thread ([this] { run(); });
}

LiveStream::~LiveStream()
{
    quitting.store (true);
    invalidate();
    wakeup.signal();
    worker.join();
}

void LiveStream::prepare (double rate)
{
    audioRate = rate;
    mixRamp.reset (rate, 0.02);
    gainRamp.reset (rate, 0.02);
    wetRamp.reset (rate, 0.01);
    mixRamp.setCurrentAndTargetValue (0.0f);
    gainRamp.setCurrentAndTargetValue (1.0f);
    wetRamp.setCurrentAndTargetValue (0.0f);
    hostRate.store (rate);
    invalidate();
    wakeup.signal();
}

void LiveStream::release()
{
    hostRate.store (0.0);
    playing.store (false);
    inputLevel.store (0.0f);
    outputLevel.store (0.0f);
    invalidate();
    wakeup.signal();
}

void LiveStream::process (juce::AudioBuffer<float>& buffer, int inputChannels, bool canGenerate,
                          float mix, float accompanimentGain) noexcept
{
    if (audioCanGenerate != canGenerate)
    {
        audioCanGenerate = canGenerate;
        invalidate();
    }

    auto epoch = revision.load();
    const int count = buffer.getNumSamples();
    if (count == 0 || buffer.getNumChannels() == 0)
        return;

    auto* left = buffer.getWritePointer (0);
    auto* right = buffer.getNumChannels() > 1 ? buffer.getWritePointer (1) : left;
    if (inputChannels == 1 && right != left)
        std::copy_n (left, count, right);

    bool live = canGenerate && accepting.load() == epoch;
    if (live)
    {
        const int backlogLimit = int (audioRate * inputBacklogSeconds);
        if (input.free() >= count && input.ready() + count <= std::max (backlogLimit, count))
            input.write (left, right, count, epoch);
        else
        {
            streamOverrun.store (true);
            invalidate();
            epoch = revision.load();
            live = false;
        }
    }

    if (audioEpoch != epoch)
    {
        audioEpoch = epoch;
        primed = false;
    }

    if (! primed)
        output.discardBefore (epoch);
    if (live && ! primed)
        primed = output.ready() >= int (audioRate * prefillSeconds);
    if (! live)
        primed = false;
    if (! canGenerate)
        wetRamp.setCurrentAndTargetValue (0.0f);

    mixRamp.setTargetValue (mix);
    gainRamp.setTargetValue (accompanimentGain);
    float inPeak = 0.0f, wetPeak = 0.0f;
    for (int i = 0; i < count; ++i)
    {
        inPeak = std::max ({ inPeak, std::abs (left[i]), std::abs (right[i]) });
        if (primed)
        {
            const auto sample = output.pop();
            primed = sample.epoch == epoch;
            if (primed)
                lastWet = sample;
        }

        wetRamp.setTargetValue (primed ? 1.0f : 0.0f);
        const float presence = wetRamp.getNextValue();
        const float blend = mixRamp.getNextValue() * presence;
        const float gain = gainRamp.getNextValue();
        if (blend > 0.0f)
        {
            if (left == right)
                left[i] = left[i] * (1.0f - blend) + (lastWet.left + lastWet.right) * (0.5f * blend * gain);
            else
            {
                left[i]  = left[i]  * (1.0f - blend) + lastWet.left  * blend * gain;
                right[i] = right[i] * (1.0f - blend) + lastWet.right * blend * gain;
            }
        }
        if (presence > 0.0f)
            wetPeak = std::max ({ wetPeak, std::abs (lastWet.left) * gain * presence,
                                  std::abs (lastWet.right) * gain * presence });
    }

    const float decay = float (std::exp (-count / (0.18 * audioRate)));
    inputLevel.store (std::max (inPeak, inputLevel.load() * decay));
    outputLevel.store (std::max (wetPeak, outputLevel.load() * decay));
    playing.store (primed);
}

void LiveStream::start()
{
    std::lock_guard lock (settingsMutex);
    if (session.running)
        return;
    session.running = true;
    session.phase = "loading";
    session.message = {};
    streamOverrun.store (false);
    invalidate();
    wakeup.signal();
}

void LiveStream::stop()
{
    std::lock_guard lock (settingsMutex);
    session.running = false;
    session.phase = "idle";
    session.message = {};
    invalidate();
    wakeup.signal();
}

void LiveStream::setModelPath (juce::String path)
{
    std::lock_guard lock (settingsMutex);
    session.modelPath = std::move (path);
    session.running = false;
    session.phase = "idle";
    session.message = {};
    invalidate();
    wakeup.signal();
}

void LiveStream::setPrompt (juce::String prompt)
{
    std::lock_guard lock (settingsMutex);
    session.prompt = prompt.trim().substring (0, 256);
}

void LiveStream::restore (juce::String modelPath, juce::String prompt)
{
    std::lock_guard lock (settingsMutex);
    session.modelPath = std::move (modelPath);
    session.prompt = prompt.trim().substring (0, 256);
    session.running = false;
    session.phase = "idle";
    session.message = {};
    invalidate();
    wakeup.signal();
}

std::pair<juce::String, juce::String> LiveStream::settings() const
{
    std::lock_guard lock (settingsMutex);
    return { session.modelPath, session.prompt };
}

juce::var LiveStream::status() const
{
    std::lock_guard lock (settingsMutex);
    auto phase = session.phase;
    auto message = session.message;
    if (phase == "buffering" && playing.load() && accepting.load() == revision.load())
        phase = "playing";
    else if (phase == "buffering" && message.isEmpty() && streamOverrun.load())
        message = "Inference fell behind and is resynchronizing. Check the runtime and hardware.";

    auto* payload = new juce::DynamicObject();
    payload->setProperty ("phase", phase);
    payload->setProperty ("message", message);
    payload->setProperty ("modelPath", session.modelPath);
    payload->setProperty ("prompt", session.prompt);
    payload->setProperty ("backend", backendName (session.modelPath));
    payload->setProperty ("inputLevel", juce::jlimit (0.0f, 1.0f, inputLevel.load()));
    payload->setProperty ("outputLevel", juce::jlimit (0.0f, 1.0f, outputLevel.load()));
    return juce::var (payload);
}

juce::String LiveStream::modelFilter()
{
#if MRT3_MLX && MRT3_GGUF
    return "*.mlxfn;*.gguf";
#elif MRT3_MLX
    return "*.mlxfn";
#else
    return "*.gguf";
#endif
}

void LiveStream::setPhase (std::uint32_t epoch, const juce::String& phase, const juce::String& message)
{
    std::lock_guard lock (settingsMutex);
    if (epoch != revision.load())
        return;
    session.phase = phase;
    session.message = message;
    if (phase == "error")
        session.running = false;
}

Controls LiveStream::currentControls() const
{
    auto controls = readControls();
    std::lock_guard lock (settingsMutex);
    controls.prompt = session.prompt.toStdString();
    return controls;
}

void LiveStream::run()
{
    const juce::ScopedNoDenormals noDenormals;
    std::unique_ptr<Model> model;
    juce::String loadedPath;
#if MRT3_LIVE_STRETCH
    bool warmed = false;
#endif
    while (! quitting.load())
    {
        std::uint32_t epoch;
        Session requested;
        {
            std::lock_guard lock (settingsMutex);
            epoch = revision.load();
            requested = session;
        }

        accepting.store (0);
        input.discard();
        if (! requested.running)
        {
            model.reset();
            loadedPath = {};
            wakeup.wait();
            continue;
        }

        const auto rate = hostRate.load();
        if (rate <= 0.0)
        {
            setPhase (epoch, "buffering", "Waiting for the audio device.");
            wakeup.wait (20);
            continue;
        }

        try
        {
            if (model == nullptr || loadedPath != requested.modelPath)
            {
                setPhase (epoch, "loading");
                model.reset();
                model = openModel (requested.modelPath);
                loadedPath = requested.modelPath;
#if MRT3_LIVE_STRETCH
                warmed = false;
#endif
            }

            if (epoch != revision.load())
                continue;

            const auto controls = currentControls();
            model->reset (controls);
#if MRT3_LIVE_STRETCH
            if (! warmed)
            {
                StereoFrame silence, warmupOutput;
                for (int frame = 0; frame < 5 && epoch == revision.load(); ++frame)
                    model->process (silence, warmupOutput, controls);
                if (epoch != revision.load())
                    continue;
                model->reset (controls);
                warmed = true;
            }

            LiveTimeStretch timeStretch;
#endif
            RateConverter toModel (rate / modelRate);
            RateConverter fromModel (modelRate / rate);
            const int maxOutput = int (std::ceil (streamFrameSamples * rate / modelRate)) + 16;
            juce::AudioBuffer<float> converted (2, maxOutput);
            StereoFrame modelIn, modelOut;
            setPhase (epoch, "buffering");
            accepting.store (epoch);

            while (epoch == revision.load())
            {
                input.discardBefore (epoch);
                const int needed = toModel.needed (streamFrameSamples);
                if (input.ready() < needed || output.free() < maxOutput)
                {
                    wakeup.wait (2);
                    continue;
                }

                toModel.commit (input.read (toModel.writeLeft(), toModel.writeRight(), needed));
#if MRT3_LIVE_STRETCH
                timeStretch.read (toModel, modelIn);
#else
                toModel.read (modelIn.left.data(), modelIn.right.data(), frameSamples);
#endif
                if (! model->process (modelIn, modelOut, currentControls()) || epoch != revision.load())
                    continue;

#if MRT3_LIVE_STRETCH
                timeStretch.write (modelOut, fromModel);
#else
                std::transform (modelOut.left.begin(), modelOut.left.end(), fromModel.writeLeft(), sanitize);
                std::transform (modelOut.right.begin(), modelOut.right.end(), fromModel.writeRight(), sanitize);
#endif
                fromModel.commit (streamFrameSamples);
                const int count = fromModel.read (converted.getWritePointer (0), converted.getWritePointer (1),
                                                  std::min (maxOutput, fromModel.available()));
                output.write (converted.getReadPointer (0), converted.getReadPointer (1), count, epoch);
            }
        }
        catch (const std::exception& error)
        {
            accepting.store (0);
            setPhase (epoch, "error", juce::String::fromUTF8 (error.what()));
            model.reset();
        }
        catch (...)
        {
            accepting.store (0);
            setPhase (epoch, "error", "The inference runtime failed.");
            model.reset();
        }
    }
}
}
