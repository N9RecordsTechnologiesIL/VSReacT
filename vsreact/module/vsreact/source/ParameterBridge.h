#pragma once

#include "RootView.h"

#include <juce_audio_processors/juce_audio_processors.h>

#include <atomic>
#include <memory>
#include <optional>
#include <vector>

namespace vsreact
{

/** Two-way binding between an AudioProcessorValueTreeState and the JS app.

    Plugin wiring:
      - chain handleNativeCall() first inside RootOptions::onNativeCall
      - attach() the RootView so host/DAW parameter changes push "param"
        events to JS listeners (the useParameter hook).

    JS protocol (all values normalized 0..1):
      call  param:list {}           -> [{id, name, label, value, text, defaultValue}, …]
      call  param:get {id}          -> {value, text, name, label, defaultValue}
      call  param:set {id, value}      (wrap in param:begin/param:end for
      call  param:begin {id}            automation-safe gestures)
      call  param:end {id}
      event param {id, value, text}
*/
class ParameterBridge : private juce::AsyncUpdater
{
public:
    explicit ParameterBridge (juce::AudioProcessorValueTreeState& state);
    ~ParameterBridge() override;

    void attach (RootView& root);

    /** Returns nullopt when the call isn't a param:* call. */
    std::optional<juce::var> handleNativeCall (const juce::String& name, const juce::var& args);

    /** Test hook: replaces the event destination. */
    void setEventSink (std::function<void (const juce::String&, const juce::var&)> sink);

    /** Test hook: delivers pending change events synchronously. */
    void flushPendingEvents() { handleUpdateNowIfNeeded(); }

private:
    // One stable listener per parameter. No callback-side ID search, growing
    // array or critical section shared with the message thread.
    struct Subscription final : juce::AudioProcessorValueTreeState::Listener
    {
        Subscription (ParameterBridge& b, const juce::String& param) : bridge (b), id (param) {}

        void parameterChanged (const juce::String&, float) override
        {
            // Only post for the first outstanding update. Release every
            // change so the consumer sees the last value in a burst.
            if (! dirty.exchange (true, std::memory_order_release))
                bridge.triggerAsyncUpdate();
        }

        ParameterBridge& bridge;
        const juce::String id;
        std::atomic<bool> dirty { false };
    };

    void handleAsyncUpdate() override;

    juce::AudioProcessorValueTreeState& apvts;
    std::vector<std::unique_ptr<Subscription>> subscriptions;
    std::function<void (const juce::String&, const juce::var&)> sendEvent;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (ParameterBridge)
};

} // namespace vsreact
