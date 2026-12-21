#include <vsreact/vsreact.h>
#include "../examples/drums/Source/DrumPattern.h"

#include <iostream>

// Headless interaction test: for each example, hit-test a real control point and
// drive a drag through the same path RootView uses, then assert the parameter
// was actually written.
//
// This exists because a reference-art UI can look perfect and still be dead:
// the visible knob is a photograph, and the thing that takes the gesture is a
// transparent view that may be mis-positioned or covered by a later sibling.
// Painting proves nothing about that. Driving a real cursor proved even less —
// synthetic mouse input on a developer's desktop lands wherever the desktop
// happens to be, and an animating panel changes pixels on its own, so "the
// screenshot differs" is not evidence the control moved.
//
// Asserting on the native param: traffic also covers the begin/set/end gesture
// bracket, which hosts need for automation and which is easy to omit.
class ExampleInteractionTests final : public juce::UnitTest
{
public:
    ExampleInteractionTests() : juce::UnitTest ("vsreact::ExampleInteraction") {}

    struct Case
    {
        const char* example;
        int editorW, editorH;
        const char* control;
        float x, y;          // editor-space point on the control
        const char* param;   // the APVTS id the drag must write
        float dy;            // drag distance; negative = upward = increase
    };

    void runTest() override
    {
        const juce::File examples { juce::String (VSREACT_EXAMPLES_DIR) };

        beginTest ("DrumDeck retains edits across editor mounts and project state restores");
        {
            DrumPattern original, restored;
            expect (original.snapshot().isVoid());
            original.set (0, 0, false);
            original.set (1, 13, true);
            original.set (2, 15, true);
            const auto firstOpen = juce::JSON::toString (original.snapshot());
            expectEquals (juce::JSON::toString (original.snapshot()), firstOpen);

            juce::XmlElement state ("PARAMS");
            expect (! restored.restoreFrom (state));
            original.saveTo (state);
            const auto xml = juce::parseXML (state.toString());
            expect (xml != nullptr && restored.restoreFrom (*xml));
            expectEquals (juce::JSON::toString (restored.snapshot()), firstOpen);
            expect (! restored.at (0, 0) && restored.at (1, 13) && restored.at (2, 15));
            state.setAttribute ("drumPattern", "bad");
            expect (! restored.restoreFrom (state));
            expectEquals (juce::JSON::toString (restored.snapshot()), firstOpen);

            for (int r = 0; r < DrumPattern::rows; ++r)
                for (int s = 0; s < DrumPattern::steps; ++s)
                    original.set (r, s, false);
            original.saveTo (state);
            expect (restored.restoreFrom (state));
            expect (restored.snapshot().isArray() && ! restored.at (1, 13));
        }

        // Points are the control centres in editor space, measured from
        // captures of the component-built UIs (pixel-scanned by each knob's
        // signature colour, then offset by the window chrome).
        const Case cases[] = {
            { "gain",    768, 512, "GAIN knob",  240.0f, 255.0f, "gain",  -80.0f },
            { "gain",    768, 512, "PAN knob",   528.0f, 255.0f, "pan",   -80.0f },
            { "drums",   836, 470, "LEVEL knob", 762.0f, 140.0f, "level", -70.0f },
            { "channel", 768, 512, "COMP knob",  528.0f, 137.0f, "comp",  -60.0f },
            { "delay",   793, 496, "TIME knob",  131.0f, 289.0f, "time",  -60.0f },
            { "synth", 560, 430, "CUTOFF knob", 373.0f, 125.0f, "cutoff", -60.0f },
            { "synth", 560, 430, "LEVEL knob", 499.0f, 294.0f, "level", -60.0f },
            { "magenta-realtime-3", 760, 520, "MIX knob", 76.0f, 359.0f, "mix", -60.0f },
            { "magenta-realtime-3", 760, 520, "TOP K knob", 666.0f, 359.0f, "topK", -60.0f },
            // compressor is stock components, so these are flexbox positions
            // rather than plate coords: the knob row is justify-between, first
            // centre at x=60 and last at x=657, all at y=337.
            { "compressor", 720, 420, "THRESH knob",  60.0f, 337.0f, "threshold", -60.0f },
            { "compressor", 720, 420, "MIX knob",    657.0f, 337.0f, "mix",       -60.0f },
        };

        for (const auto& c : cases)
            runCase (examples, c);
    }

private:
    static constexpr double startValue = 0.5;

    void runCase (const juce::File& examples, const Case& c)
    {
        beginTest (juce::String (c.example) + ": drag " + c.control + " writes " + c.param);

        const auto bundle = examples.getChildFile (c.example).getChildFile ("ui/build/main.js");

        if (! bundle.existsAsFile())
        {
            logMessage ("skipped (not built): " + bundle.getFullPathName());
            return;
        }

        vsreact::ShadowTree tree;
        juce::String error;

        // Every native call, in order — the assertions read this back.
        juce::StringArray callLog;
        DrumPattern drums;
        drums.set (0, 0, false);

        vsreact::JsRuntime::Callbacks cbs;
        cbs.onError = [&] (const juce::String& m, const juce::String&) { error = m; };
        cbs.onFlush = [&] (const juce::String& ops) { tree.applyOpsJson (ops); };
        cbs.onLog = [] (const juce::String&, const juce::String&) {};
        cbs.onSetTimer = [] (int, int) {};
        cbs.onClearTimer = [] (int) {};
        cbs.onRegisterFont = [] (const juce::String&, const juce::String&, int) {};
        cbs.onRegisterImage = [&tree] (const juce::String& src)
        {
            return tree.resources().images.registerImage (src);
        };

        cbs.onNativeCall = [&] (const juce::String& call, const juce::var& args) -> juce::var
        {
            const auto id = args.getProperty ("id", "").toString();

            if (call.startsWith ("drums:"))
            {
                callLog.add (call);
                if (call == "drums:getPattern") return drums.snapshot();
                if (call == "drums:cell")
                    drums.set (int (args["row"]), int (args["step"]), bool (args["on"]));
                if (call == "drums:pattern")
                    return drums.setRows (args["rows"]);
                return true;
            }

            if (call.startsWith ("param:"))
                callLog.add (call + " " + id
                             + (call == "param:set"
                                    ? (" " + juce::String ((double) args.getProperty ("value", 0.0), 4))
                                    : juce::String()));

            // Answer param:get with a mid-range value so the drag has a defined
            // starting point; without it useParameter starts at 0 and an
            // upward drag can't be distinguished from a clamp.
            if (call == "param:get")
            {
                auto* state = new juce::DynamicObject();
                state->setProperty ("value", startValue);
                state->setProperty ("text", "");
                state->setProperty ("name", id);
                state->setProperty ("label", "");
                state->setProperty ("defaultValue", startValue);
                return juce::var (state);
            }

            if (call == "param:list")
                return juce::var (juce::Array<juce::var>());

            return juce::var();
        };

        vsreact::JsRuntime js { cbs };

        if (! js.evaluate (bundle.loadFileAsString(), bundle.getFileName()))
        {
            expect (false, juce::String (c.example) + ": bundle failed to evaluate");
            return;
        }

        tree.computeLayout ((float) c.editorW, (float) c.editorH);

        if (juce::String (c.example) == "drums")
        {
            // Reopen with the first kick explicitly off. The UI must display
            // that pattern and send ON when the user clicks the first pad.
            expect (callLog.contains ("drums:getPattern") && ! callLog.contains ("drums:pattern"));
            const auto click = [&] (float x, float y)
            {
                auto* node = vsreact::hitTest (*tree.root(), { x, y });
                while (node != nullptr && ! node->listeners.contains ("click"))
                    node = node->parent;
                if (node == nullptr) return false;
                auto* event = new juce::DynamicObject();
                event->setProperty ("kind", "event");
                event->setProperty ("nodeId", node->id);
                event->setProperty ("type", "click");
                js.dispatch (juce::var (event));
                tree.computeLayout ((float) c.editorW, (float) c.editorH);
                return true;
            };
            expect (click (113, 254) && drums.at (0, 0));
            expect (click (580, 405) && ! drums.at (0, 0)); // Undo
            expect (error.isEmpty(), error);
        }

        // ── hit test, exactly as RootView::mouseDown does ──
        const juce::Point<float> press { c.x, c.y };
        auto* hit = vsreact::hitTest (*tree.root(), press);

        if (hit == nullptr)
        {
            expect (false, juce::String (c.example) + ": nothing hit at ("
                               + juce::String (c.x) + "," + juce::String (c.y)
                               + ") — the " + c.control + " hit zone is missing or misplaced");
            return;
        }

        int dragNodeId = 0;

        for (auto* node = hit; node != nullptr; node = node->parent)
            if (node->listeners.contains ("drag") || node->listeners.contains ("dragstart")
                || node->listeners.contains ("dragend"))
            {
                dragNodeId = node->id;
                break;
            }

        if (dragNodeId == 0)
        {
            expect (false, juce::String (c.example) + ": the node under " + c.control
                               + " has no drag listener — something is covering it");
            return;
        }

        // ── drive the gesture: dragstart at the press, then drag by dy ──
        dispatchDrag (js, dragNodeId, "dragstart", 0.0f, 0.0f, press);
        dispatchDrag (js, dragNodeId, "drag", 0.0f, c.dy, press);
        dispatchDrag (js, dragNodeId, "dragend", 0.0f, c.dy, press);

        // ── assertions ──
        const auto setPrefix = "param:set " + juce::String (c.param) + " ";
        int setIndex = -1;
        double wrote = startValue;

        for (int i = 0; i < callLog.size(); ++i)
            if (callLog[i].startsWith (setPrefix))
            {
                setIndex = i;
                wrote = callLog[i].substring (setPrefix.length()).getDoubleValue();
            }

        const auto beginIndex = callLog.indexOf ("param:begin " + juce::String (c.param));
        const auto endIndex = callLog.indexOf ("param:end " + juce::String (c.param));

        std::cout << "INTERACT " << c.example << " " << c.control
                  << ": node=" << dragNodeId
                  << ", " << startValue << " -> " << juce::String (wrote, 4)
                  << ", gesture begin=" << beginIndex << " set=" << setIndex
                  << " end=" << endIndex
                  << (error.isNotEmpty() ? (", ERROR: " + error) : juce::String())
                  << std::endl;

        expect (error.isEmpty(), juce::String (c.example) + ": JS error: " + error);
        expect (setIndex >= 0, juce::String (c.example) + ": dragging " + c.control
                                   + " never wrote " + c.param + " (calls: " + callLog.joinIntoString (", ") + ")");

        // Upward drag must raise the value, and by a usable amount rather than
        // a rounding wobble.
        expect (wrote > startValue + 0.05,
                juce::String (c.example) + ": " + c.param + " moved from " + juce::String (startValue)
                    + " to only " + juce::String (wrote, 4) + " over " + juce::String (-c.dy) + "px up");

        // begin/end must bracket the write, or the host records no automation
        // gesture and some DAWs drop the change.
        expect (beginIndex >= 0 && beginIndex < setIndex,
                juce::String (c.example) + ": " + c.param + " was set without a preceding param:begin");
        expect (endIndex > setIndex,
                juce::String (c.example) + ": " + c.param + " gesture never ended (param:end missing)");
    }

    static void dispatchDrag (vsreact::JsRuntime& js, int nodeId, const juce::String& type,
                              float dx, float dy, juce::Point<float> start)
    {
        auto* payload = new juce::DynamicObject();
        payload->setProperty ("dx", dx);
        payload->setProperty ("dy", dy);
        payload->setProperty ("x", start.x + dx);
        payload->setProperty ("y", start.y + dy);

        auto* message = new juce::DynamicObject();
        message->setProperty ("kind", "event");
        message->setProperty ("nodeId", nodeId);
        message->setProperty ("type", type);
        message->setProperty ("payload", juce::var (payload));

        js.dispatch (juce::var (message));
    }
};

static ExampleInteractionTests exampleInteractionTests;
