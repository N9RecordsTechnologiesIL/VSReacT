#pragma once

#include "Model.h"

#include <juce_audio_processors/juce_audio_processors.h>

#include <atomic>
#include <cstdint>
#include <functional>
#include <mutex>
#include <thread>
#include <vector>

namespace mrt
{
class LiveStream
{
public:
    using ControlReader = std::function<Controls()>;

    explicit LiveStream (ControlReader);
    ~LiveStream();

    void prepare (double sampleRate);
    void release();
    void process (juce::AudioBuffer<float>&, int inputChannels, bool canGenerate,
                  float mix, float accompanimentGain) noexcept;

    void start();
    void stop();
    void setModelPath (juce::String);
    void setPrompt (juce::String);
    void restore (juce::String modelPath, juce::String prompt);
    std::pair<juce::String, juce::String> settings() const;
    juce::var status() const;

    static juce::String modelFilter();

private:
    struct Sample
    {
        float left = 0.0f, right = 0.0f;
        std::uint32_t epoch = 0;
    };

    // One producer and one consumer per direction. Only the consumer discards.
    class Queue
    {
    public:
        int ready() const noexcept { return fifo.getNumReady(); }
        int free() const noexcept { return fifo.getFreeSpace(); }
        void write (const float* left, const float* right, int count, std::uint32_t epoch) noexcept;
        int read (float* left, float* right, int count) noexcept;
        Sample pop() noexcept;
        void discard() noexcept;
        void discardBefore (std::uint32_t epoch) noexcept;

    private:
        static constexpr int capacity = 131072;
        juce::AbstractFifo fifo { capacity };
        std::vector<Sample> data = std::vector<Sample> (capacity);
    };

    struct Session
    {
        juce::String modelPath;
        juce::String prompt { "warm electric piano and soft jazz percussion" };
        juce::String phase { "idle" };
        juce::String message;
        bool running = false;
    };

    void run();
    void setPhase (std::uint32_t, const juce::String&, const juce::String& = {});
    Controls currentControls() const;
    void invalidate() noexcept { revision.fetch_add (1); }

    ControlReader readControls;
    mutable std::mutex settingsMutex;
    Session session;
    Queue input, output;
    juce::WaitableEvent wakeup;
    std::atomic<double> hostRate { 0.0 };
    std::atomic<bool> quitting { false }, playing { false }, streamOverrun { false };
    std::atomic<std::uint32_t> revision { 1 }, accepting { 0 };
    std::atomic<float> inputLevel { 0.0f }, outputLevel { 0.0f };

    // Accessed only by the audio callback and prepareToPlay.
    std::uint32_t audioEpoch = 0;
    double audioRate = 48000.0;
    bool audioCanGenerate = false, primed = false;
    Sample lastWet;
    juce::LinearSmoothedValue<float> mixRamp, gainRamp, wetRamp;
    std::thread worker;
};
}
