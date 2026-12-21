#include "ParameterBridge.h"

#include <cmath>

namespace vsreact
{

namespace
{
    // The parameter's natural range (units, skew) so the UI never has to
    // mirror the APVTS layout in TS — mirrored constants drift. getParameter
    // returns RangedAudioParameter, so the range is always available.
    void addRangeMetadata (juce::DynamicObject& entry, const juce::RangedAudioParameter& parameter)
    {
        const auto& range = parameter.getNormalisableRange();
        entry.setProperty ("min", range.start);
        entry.setProperty ("max", range.end);
        entry.setProperty ("interval", range.interval);
        entry.setProperty ("skew", range.skew);
        entry.setProperty ("symmetricSkew", range.symmetricSkew);
    }
}

ParameterBridge::ParameterBridge (juce::AudioProcessorValueTreeState& state)
    : apvts (state)
{
    for (auto* parameter : apvts.processor.getParameters())
        if (auto* ranged = dynamic_cast<juce::RangedAudioParameter*> (parameter))
            if (ranged->getParameterID().isNotEmpty())
                subscriptions.push_back (std::make_unique<Subscription> (*this, ranged->getParameterID()));

    for (const auto& slot : subscriptions)
        apvts.addParameterListener (slot->id, slot.get());
}

ParameterBridge::~ParameterBridge()
{
    // Detach producers before cancelling the final queued delivery.
    for (const auto& slot : subscriptions)
        apvts.removeParameterListener (slot->id, slot.get());

    cancelPendingUpdate();
}

void ParameterBridge::attach (RootView& root)
{
    sendEvent = [target = juce::Component::SafePointer<RootView> (&root)]
                (const juce::String& name, const juce::var& payload)
    {
        if (target != nullptr)
            target->sendNativeEvent (name, payload);
    };
}

void ParameterBridge::setEventSink (std::function<void (const juce::String&, const juce::var&)> sink)
{
    sendEvent = std::move (sink);
}

std::optional<juce::var> ParameterBridge::handleNativeCall (const juce::String& name,
                                                            const juce::var& args)
{
    if (! name.startsWith ("param:"))
        return std::nullopt;

    if (name == "param:list")
    {
        juce::Array<juce::var> list;

        for (const auto& slot : subscriptions)
            if (auto* parameter = apvts.getParameter (slot->id))
            {
                auto* entry = new juce::DynamicObject();
                entry->setProperty ("id", slot->id);
                entry->setProperty ("name", parameter->getName (64));
                entry->setProperty ("label", parameter->getLabel());
                entry->setProperty ("value", parameter->getValue());
                entry->setProperty ("text", parameter->getCurrentValueAsText());
                entry->setProperty ("defaultValue", parameter->getDefaultValue());
                addRangeMetadata (*entry, *parameter);
                list.add (juce::var (entry));
            }

        return juce::var (list);
    }

    auto* parameter = apvts.getParameter (args["id"].toString());

    if (parameter == nullptr)
        return juce::var();

    if (name == "param:get")
    {
        auto* result = new juce::DynamicObject();
        result->setProperty ("value", parameter->getValue());
        result->setProperty ("text", parameter->getCurrentValueAsText());
        result->setProperty ("name", parameter->getName (64));
        result->setProperty ("label", parameter->getLabel());
        result->setProperty ("defaultValue", parameter->getDefaultValue());
        addRangeMetadata (*result, *parameter);
        return juce::var (result);
    }

    if (name == "param:set")
    {
        const auto raw = static_cast<float> (static_cast<double> (args["value"]));

        // jlimit passes NaN straight through — a NaN would poison the
        // parameter (garbage text, stuck UI) until the next honest set.
        if (! std::isfinite (raw))
            return juce::var();

        parameter->setValueNotifyingHost (juce::jlimit (0.0f, 1.0f, raw));
        return juce::var();
    }

    if (name == "param:begin")
    {
        parameter->beginChangeGesture();
        return juce::var();
    }

    if (name == "param:end")
    {
        parameter->endChangeGesture();
        return juce::var();
    }

    return std::nullopt;
}

void ParameterBridge::handleAsyncUpdate()
{
    for (const auto& slot : subscriptions)
    {
        // Clear before invoking JS. An edit racing this exchange either
        // belongs to this delivery or posts a new one for the next turn.
        if (! slot->dirty.load (std::memory_order_acquire)
            || ! slot->dirty.exchange (false, std::memory_order_acquire)
            || sendEvent == nullptr)
            continue;

        if (auto* parameter = apvts.getParameter (slot->id))
        {
            auto* payload = new juce::DynamicObject();
            payload->setProperty ("id", slot->id);
            payload->setProperty ("value", parameter->getValue());
            payload->setProperty ("text", parameter->getCurrentValueAsText());
            sendEvent ("param", juce::var (payload));
        }
    }
}

} // namespace vsreact
