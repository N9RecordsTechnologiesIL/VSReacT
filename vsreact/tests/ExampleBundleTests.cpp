#include <vsreact/vsreact.h>

#include <iostream>

// Headless smoke test: every example's built UI bundle must evaluate in
// QuickJS, emit a first commit, and raise no JS error. This catches the class
// of failure where a plugin launches but never shows an editor (the bundle
// threw or hung during the RootView constructor's evaluate()), which is
// otherwise only visible by launching a GUI.
//
// Bundles are built artifacts, so a missing one skips rather than fails.
class ExampleBundleTests final : public juce::UnitTest
{
public:
    ExampleBundleTests() : juce::UnitTest ("vsreact::ExampleBundles") {}

    void runTest() override
    {
        const juce::File examples { juce::String (VSREACT_EXAMPLES_DIR) };

        // Use real editor bounds. The compressor also supports resizing.
        struct Panel { const char* exampleName; int width, height; };
        const Panel panels[] = {
            { "gain", 768, 512 }, { "drums", 836, 470 }, { "channel", 768, 512 },
            { "delay", 793, 496 }, { "compressor", 720, 420 }, { "compressor", 600, 360 },
            { "synth", 560, 430 }, { "magenta-realtime-3", 760, 520 },
        };
        const auto snapshots = juce::SystemStats::getEnvironmentVariable ("VSREACT_SNAPSHOT_DIR", {});

        // Optional sample parameter snapshots from the host, keyed by example and id.
        const auto fixtures = snapshots.isEmpty() ? juce::var()
            : juce::JSON::parse (juce::File (snapshots).getChildFile ("parameters.json"));

        beginTest ("Error overlay keeps the full trace accessible at small sizes");
        {
            vsreact::ErrorOverlay overlay;
            overlay.setBounds (0, 0, 360, 196);
            const auto stack = juce::String::repeatedString ("    at render (src/main.tsx:42)\n", 40);
            overlay.show ("ReferenceError: missing parameter", stack);
            auto* details = dynamic_cast<juce::TextEditor*> (overlay.getChildComponent (0));
            expect (details != nullptr && details->isReadOnly() && details->getText().endsWith (stack));
            expect (details != nullptr && details->getCaretRectangle().getY() >= 0);
            expect (details != nullptr && ! overlay.getChildComponent (1)->getBounds().intersects (details->getBounds()));

            if (snapshots.isNotEmpty())
            {
                juce::MemoryOutputStream png;
                const auto image = overlay.createComponentSnapshot (overlay.getLocalBounds());
                expect (juce::PNGImageFormat().writeImageToStream (image, png));
                const juce::File directory (snapshots);
                expect (directory.createDirectory().wasOk());
                expect (directory.getChildFile ("error-360.png").replaceWithData (png.getData(), png.getDataSize()));
            }
        }

        for (const auto& panel : panels)
        {
            const auto* exampleName = panel.exampleName;
            const auto key = juce::String (exampleName) + "-" + juce::String (panel.width);
            beginTest ("bundle evaluates: " + key);

            const auto bundle = examples.getChildFile (exampleName).getChildFile ("ui/build/main.js");

            if (! bundle.existsAsFile())
            {
                logMessage ("skipped (not built): " + bundle.getFullPathName());
                continue;
            }

            juce::String error, errorStack;
            int flushes = 0, createOps = 0;

            // Drive the ops into a real ShadowTree, lay it out, and paint it —
            // the RootView pipeline. Evaluating alone misses hangs/faults in
            // layout and painting, which is exactly where an editor that never
            // appears goes wrong.
            vsreact::ShadowTree tree;
            const int editorW = panel.width, editorH = panel.height;

            vsreact::JsRuntime::Callbacks cbs;

            cbs.onError = [&] (const juce::String& m, const juce::String& s) { error = m; errorStack = s; };

            cbs.onFlush = [&] (const juce::String& opsJson)
            {
                ++flushes;
                // Count node creations so "it rendered something" is measured,
                // not assumed.
                const auto ops = juce::JSON::parse (opsJson);
                if (auto* arr = ops.getArray())
                    for (const auto& op : *arr)
                        if (auto* one = op.getArray(); one != nullptr && one->size() > 0
                            && (*one)[0].toString() == "create")
                            ++createOps;

                tree.applyOpsJson (opsJson);
            };

            // Enough of the host surface that a real UI can start up.
            cbs.onLog = [] (const juce::String&, const juce::String&) {};
            cbs.onSetTimer = [] (int, int) {};
            cbs.onClearTimer = [] (int) {};
            cbs.onNativeCall = [&] (const juce::String& call, const juce::var& args)
            {
                return call == "param:get" ? fixtures.getProperty (exampleName, {}).getProperty (args["id"].toString(), {})
                                           : juce::var();
            };

            // Register fonts and images into the tree's own resources, as
            // RootView does — otherwise custom-typeface text silently falls
            // back to a system font and registered plates paint nothing, and
            // this never exercises the real paint path.
            int fontsRegistered = 0, fontsFailed = 0;

            cbs.onRegisterFont = [&] (const juce::String& fam, const juce::String& src, int w)
            {
                if (tree.resources().fonts.registerFont (fam, src, w)) ++fontsRegistered;
                else ++fontsFailed;
            };

            cbs.onRegisterImage = [&] (const juce::String& src)
            {
                return tree.resources().images.registerImage (src);
            };

            const auto source = bundle.loadFileAsString();
            const auto started = juce::Time::getMillisecondCounterHiRes();

            vsreact::JsRuntime js { cbs };
            const bool ok = js.evaluate (source, bundle.getFileName());

            const auto evalMs = juce::Time::getMillisecondCounterHiRes() - started;

            // Layout, then paint into an offscreen image — timed separately so a
            // slow/hanging stage is identifiable.
            const auto laidOutAt = juce::Time::getMillisecondCounterHiRes();
            tree.computeLayout ((float) editorW, (float) editorH);
            // Give responsive panels one layout pass, as RootView does.
            std::vector<std::pair<int, juce::Rectangle<float>>> measurements;
            std::function<void (const vsreact::Node&)> collect = [&] (const vsreact::Node& node)
            {
                if (node.listeners.contains ("layout"))
                    measurements.emplace_back (node.id, node.frame);
                for (const auto* child : node.children)
                    collect (*child);
            };
            collect (*tree.root());
            for (const auto& [id, bounds] : measurements)
            {
                auto* rect = new juce::DynamicObject();
                rect->setProperty ("x", bounds.getX());
                rect->setProperty ("y", bounds.getY());
                rect->setProperty ("width", bounds.getWidth());
                rect->setProperty ("height", bounds.getHeight());
                auto* message = new juce::DynamicObject();
                message->setProperty ("kind", "event");
                message->setProperty ("nodeId", id);
                message->setProperty ("type", "layout");
                message->setProperty ("payload", juce::var (rect));
                js.dispatch (juce::var (message));
            }
            if (! measurements.empty())
                tree.computeLayout ((float) editorW, (float) editorH);
            const auto layoutMs = juce::Time::getMillisecondCounterHiRes() - laidOutAt;

            const auto paintStart = juce::Time::getMillisecondCounterHiRes();
            {
                // Fonts/images resolve through the tree's own resources now —
                // nothing to activate globally.
                juce::Image target (juce::Image::ARGB, editorW, editorH, true,
                                    juce::SoftwareImageType());
                {
                    juce::Graphics g (target);
                    vsreact::Painter::paint (g, *tree.root(), target);
                }

                // Time warm frames separately from start-up, layout and PNG encoding.
                const auto frames = juce::jlimit (0, 500, juce::SystemStats::getEnvironmentVariable
                    ("VSREACT_BENCH_FRAMES", {}).getIntValue());
                if (frames > 0)
                {
                    const auto start = juce::Time::getMillisecondCounterHiRes();
                    for (int i = 0; i < frames; ++i)
                    {
                        juce::Graphics g (target);
                        vsreact::Painter::paint (g, *tree.root(), target);
                    }
                    std::cout << "FRAME " << key << " " << juce::String (
                        (juce::Time::getMillisecondCounterHiRes() - start) / frames, 3)
                              << " ms " << bundle.getSize() << " bytes" << std::endl;
                }

                // Opt-in visual checks, with no filesystem writes during normal CI.
                if (snapshots.isNotEmpty())
                {
                    const juce::File directory (snapshots);
                    expect (directory.createDirectory().wasOk());
                    juce::MemoryOutputStream png;
                    expect (juce::PNGImageFormat().writeImageToStream (target, png));
                    expect (directory.getChildFile (key + ".png").replaceWithData (png.getData(), png.getDataSize()));
                }
            }
            const auto paintMs = juce::Time::getMillisecondCounterHiRes() - paintStart;

            std::cout << "BUNDLE " << exampleName << ": eval=" << juce::String (evalMs, 1)
                      << " ms layout=" << juce::String (layoutMs, 1)
                      << " ms paint=" << juce::String (paintMs, 1)
                      << " ms, flushes=" << flushes << ", creates=" << createOps
                      << ", fonts=" << fontsRegistered << "/" << (fontsRegistered + fontsFailed)
                      << (error.isNotEmpty() ? (", ERROR: " + error) : juce::String())
                      << std::endl;

            if (error.isNotEmpty())
                logMessage ("stack: " + errorStack);

            expect (ok, juce::String (exampleName) + ": evaluate() failed");
            expect (error.isEmpty(), juce::String (exampleName) + ": JS error: " + error);
            expect (createOps > 0, juce::String (exampleName) + ": rendered no nodes");
        }
    }
};

static ExampleBundleTests exampleBundleTests;
