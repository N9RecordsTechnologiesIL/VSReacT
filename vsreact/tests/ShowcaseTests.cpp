#include <vsreact/vsreact.h>

// Visit every page in one live instance. This exercises the same host listeners,
// cache invalidation and renderer as the VST without requiring a DAW in CI.
class ShowcaseTests final : public juce::UnitTest
{
public:
    ShowcaseTests() : juce::UnitTest ("vsreact::Showcase") {}

    void runTest() override
    {
        const auto file = juce::File (VSREACT_EXAMPLES_DIR).getChildFile ("showcase/ui/build/main.js");
        if (! file.existsAsFile())
        {
            logMessage ("skipped (not built): " + file.getFullPathName());
            return;
        }
        beginTest ("Load the complete controls plugin");
        vsreact::ShadowTree tree;
        vsreact::JsRuntime::Callbacks host;
        host.onError = [this] (const auto& msg, const auto& stack) { expect (false, msg + stack); };
        host.onFlush = [&] (const auto& ops) { tree.applyOpsJson (ops); };
        host.onRegisterImage = [&] (const auto& src) { return tree.resources().images.registerImage (src); };
        host.onSetTimer = [] (int, int) {};
        host.onClearTimer = [] (int) {};
        host.onLog = [] (const juce::String&, const juce::String&) {};
        const auto params = juce::JSON::parse (R"([{"id":"gain","name":"Gain","text":"0.0","value":0.909},
                                                {"id":"pan","name":"Pan","text":"Center","value":0.5}])");
        host.onNativeCall = [&] (const juce::String& call, const juce::var& args) -> juce::var
        {
            if (call == "param:list") return params;
            if (call == "param:get") return params[args["id"].toString() == "gain" ? 0 : 1];
            return {};
        };
        vsreact::JsRuntime js (host);
        const bool ok = js.evaluate (file.loadFileAsString(), "main.js");
        expect (ok);
        if (! ok) return;
        const auto snapshots = juce::SystemStats::getEnvironmentVariable ("VSREACT_SNAPSHOT_DIR", {});
        const auto click = [&] (const juce::String& label)
        {
            tree.computeLayout (920, 608);
            auto* node = findText (tree.root(), label);
            while (node && ! node->listeners.contains ("click")) node = node->parent;
            expect (node != nullptr, "Missing control " + label);
            if (! node) return;
            auto* hit = vsreact::hitTest (*tree.root(), node->frame.getCentre());
            while (hit && ! hit->listeners.contains ("click")) hit = hit->parent;
            expect (hit == node, "Covered control " + label);
            auto* event = new juce::DynamicObject();
            event->setProperty ("kind", "event");
            event->setProperty ("nodeId", node->id);
            event->setProperty ("type", "click");
            event->setProperty ("payload", juce::var (new juce::DynamicObject()));
            js.dispatch (juce::var (event));
        };

        juce::Array<juce::Colour> colours;
        for (const juce::String theme : { "Instrument", "Stealth", "Steel", "Ember", "Standard", "Ether", "Neon", "Blueprint" })
        {
            beginTest ("Select theme and render all pages: " + theme);
            click (theme);
            for (const juce::String page : { "Controls", "Switches", "Displays", "Perform", "Panels" })
            {
                click (page);
                const auto title = page == "Controls" ? "01   /   ROTARY" : page == "Switches" ? "01   /   POWER"
                                   : page == "Displays" ? "01   /   TEST LEVEL" : page == "Perform" ? "01   /   NOTES AND STEPS"
                                   : "01   /   LAYOUT";
                expect (findText (tree.root(), title) != nullptr, "Page did not switch to " + page);
                tree.computeLayout (920, 608);
                juce::Image image (juce::Image::ARGB, 920, 608, true, juce::SoftwareImageType());
                {
                    juce::Graphics g (image);
                    vsreact::Painter::paint (g, *tree.root(), image);
                }
                expect (image.getPixelAt (40, 40).getAlpha() > 0, "Editor must not be transparent");
                if (page == "Controls")
                {
                    const auto surface = image.getPixelAt (2, 2);
                    expect (! colours.contains (surface), "Theme failed to change to " + theme);
                    colours.add (surface);
                }
                if (snapshots.isNotEmpty())
                {
                    const auto folder = juce::File (snapshots).getChildFile ("showcase");
                    expect (folder.createDirectory().wasOk());
                    juce::MemoryOutputStream png;
                    expect (juce::PNGImageFormat().writeImageToStream (image, png));
                    expect (folder.getChildFile (theme + "-" + page + ".png").replaceWithData (png.getData(), png.getDataSize()));
                }
            }
        }
    }

private:
    static vsreact::Node* findText (vsreact::Node* node, const juce::String& label)
    {
        if (node->type == "rawtext" && node->text == label) return node;
        for (auto* child : node->children)
            if (auto* match = findText (child, label)) return match;
        return nullptr;
    }
};
static ShowcaseTests showcaseTests;
