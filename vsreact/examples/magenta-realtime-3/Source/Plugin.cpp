#include "LiveStream.h"

#include <BinaryData.h>
#include <juce_audio_utils/juce_audio_utils.h>
#include <vsreact/vsreact.h>

namespace
{
constexpr auto stateType = "MRT3";

juce::AudioProcessorValueTreeState::ParameterLayout createLayout()
{
    using juce::AudioParameterFloat;
    using juce::AudioParameterFloatAttributes;

    juce::AudioProcessorValueTreeState::ParameterLayout layout;
    const auto addFloat = [&] (const char* id, const char* label, float minimum, float maximum,
                                float step, float initial, const char* unit = "")
    {
        layout.add (std::make_unique<AudioParameterFloat> (
            juce::ParameterID { id, 1 }, label, juce::NormalisableRange<float> { minimum, maximum, step },
            initial, AudioParameterFloatAttributes().withLabel (unit)));
    };

    addFloat ("mix", "Mix", 0.0f, 100.0f, 1.0f, 50.0f, "%");
    addFloat ("output", "Accompaniment Output", -24.0f, 12.0f, 0.1f, 0.0f, "dB");
    addFloat ("styleGuidance", "Style Guidance", -1.0f, 4.0f, 0.2f, 1.4f);
    addFloat ("audioGuidance", "Input Guidance", 0.0f, 2.0f, 0.1f, 0.6f);
    addFloat ("roleGuidance", "Role Guidance", -1.0f, 4.0f, 0.2f, 3.6f);
    addFloat ("temperature", "Temperature", 0.1f, 2.0f, 0.05f, 1.0f);
    layout.add (std::make_unique<juce::AudioParameterInt> (
        juce::ParameterID { "topK", 1 }, "Top K", 1, 128, 30));
    layout.add (std::make_unique<juce::AudioParameterChoice> (
        juce::ParameterID { "role", 1 }, "Role",
        juce::StringArray { "Auto", "Bass", "Drums", "Other", "Bass + Drums", "Bass + Other",
                            "Drums + Other", "Bass + Drums + Other" },
        0));
    return layout;
}

class Processor final : public juce::AudioProcessor
{
public:
    Processor()
        : AudioProcessor (BusesProperties().withInput ("Input", juce::AudioChannelSet::stereo(), true)
                                          .withOutput ("Output", juce::AudioChannelSet::stereo(), true)),
          state (*this, nullptr, stateType, createLayout()),
          stream ([this]
          {
              return mrt::Controls { {}, int (role->load()), style->load(), audio->load(),
                                     roleGuidance->load(), temperature->load(), int (topK->load()) };
          })
    {
    }

    const juce::String getName() const override { return "Magenta RealTime 3"; }
    double getTailLengthSeconds() const override { return 0.0; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}

    void prepareToPlay (double sampleRate, int) override { stream.prepare (sampleRate); }
    void releaseResources() override { stream.release(); }

    bool isBusesLayoutSupported (const BusesLayout& layout) const override
    {
        const auto input = layout.getMainInputChannelSet();
        const auto outputLayout = layout.getMainOutputChannelSet();
        return (input == juce::AudioChannelSet::mono() || input == juce::AudioChannelSet::stereo())
            && (outputLayout == juce::AudioChannelSet::stereo()
                || (outputLayout == juce::AudioChannelSet::mono() && input == juce::AudioChannelSet::mono()));
    }

    using AudioProcessor::processBlock;
    void processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer&) override
    {
        render (buffer, ! isNonRealtime());
    }

    using AudioProcessor::processBlockBypassed;
    void processBlockBypassed (juce::AudioBuffer<float>& buffer, juce::MidiBuffer&) override
    {
        render (buffer, false);
    }

    bool hasEditor() const override { return true; }
    juce::AudioProcessorEditor* createEditor() override;

    void getStateInformation (juce::MemoryBlock& data) override
    {
        auto tree = state.copyState();
        const auto [path, prompt] = stream.settings();
        tree.setProperty ("modelPath", path, nullptr);
        tree.setProperty ("prompt", prompt, nullptr);
        if (auto xml = tree.createXml())
            copyXmlToBinary (*xml, data);
    }

    void setStateInformation (const void* data, int size) override
    {
        auto xml = getXmlFromBinary (data, size);
        if (xml == nullptr || ! xml->hasTagName (stateType))
            return;

        auto tree = juce::ValueTree::fromXml (*xml);
        const auto [path, prompt] = stream.settings();
        stream.restore (tree.getProperty ("modelPath", path).toString(),
                        tree.getProperty ("prompt", prompt).toString());
        state.replaceState (tree);
    }

    juce::AudioProcessorValueTreeState state;

private:
    void render (juce::AudioBuffer<float>& buffer, bool canGenerate)
    {
        juce::ScopedNoDenormals noDenormals;
        stream.process (buffer, getTotalNumInputChannels(), canGenerate, mix->load() * 0.01f,
                        juce::Decibels::decibelsToGain (output->load()));
    }

    const std::atomic<float>* const mix = state.getRawParameterValue ("mix");
    const std::atomic<float>* const output = state.getRawParameterValue ("output");
    const std::atomic<float>* const role = state.getRawParameterValue ("role");
    const std::atomic<float>* const style = state.getRawParameterValue ("styleGuidance");
    const std::atomic<float>* const audio = state.getRawParameterValue ("audioGuidance");
    const std::atomic<float>* const roleGuidance = state.getRawParameterValue ("roleGuidance");
    const std::atomic<float>* const temperature = state.getRawParameterValue ("temperature");
    const std::atomic<float>* const topK = state.getRawParameterValue ("topK");

public:
    mrt::LiveStream stream;
};

class Editor final : public juce::AudioProcessorEditor, private juce::Timer
{
public:
    explicit Editor (Processor& p) : AudioProcessorEditor (&p), processor (p), bridge (p.state)
    {
        vsreact::RootOptions options;
        options.bundleSource = juce::String::fromUTF8 (BinaryData::main_js, BinaryData::main_jsSize);
        options.onNativeCall = [this] (const juce::String& name, const juce::var& args) -> juce::var
        {
            if (name == "mrt.status") return processor.stream.status();
            if (name == "mrt.chooseModel") openChooser();
            else if (name == "mrt.start") processor.stream.start();
            else if (name == "mrt.stop") processor.stream.stop();
            else if (name == "mrt.prompt") processor.stream.setPrompt (args.getProperty ("text", {}).toString());
            else
            {
                if (auto handled = bridge.handleNativeCall (name, args))
                    return *handled;
                return {};
            }
            return processor.stream.status();
        };

        root = std::make_unique<vsreact::RootView> (std::move (options));
        bridge.attach (*root);
        addAndMakeVisible (*root);
        setSize (760, 520);
        startTimerHz (20);
    }

    void resized() override { root->setBounds (getLocalBounds()); }

private:
    void timerCallback() override { root->sendNativeEvent ("mrt.status", processor.stream.status()); }

    void openChooser()
    {
        if (chooser != nullptr)
            return;

        const auto savedPath = processor.stream.settings().first;
        const auto initial = juce::File::isAbsolutePath (savedPath)
            ? juce::File (savedPath)
            : juce::File::getSpecialLocation (juce::File::userDocumentsDirectory);
        chooser = std::make_unique<juce::FileChooser> (
            "Choose a Magenta RealTime 3 model", initial, mrt::LiveStream::modelFilter(), true, false, this);

        chooser->launchAsync (juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectFiles,
            [safe = juce::Component::SafePointer<Editor> (this)] (const juce::FileChooser& dialog)
            {
                if (safe == nullptr)
                    return;
                if (const auto selected = dialog.getResult(); selected.existsAsFile())
                    safe->processor.stream.setModelPath (selected.getFullPathName());
                // Keep the chooser alive through its own completion callback.
                juce::MessageManager::callAsync ([safe]
                {
                    if (safe != nullptr)
                        safe->chooser.reset();
                });
            });
    }

    Processor& processor;
    vsreact::ParameterBridge bridge;
    std::unique_ptr<vsreact::RootView> root;
    std::unique_ptr<juce::FileChooser> chooser;
};

juce::AudioProcessorEditor* Processor::createEditor() { return new Editor (*this); }
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new Processor(); }
