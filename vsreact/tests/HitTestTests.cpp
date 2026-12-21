#include <vsreact/vsreact.h>

class HitTestTests final : public juce::UnitTest
{
public:
    HitTestTests() : juce::UnitTest ("vsreact::hitTest") {}

    void runTest() override
    {
        beginTest ("topmost interactive node wins; plain views are transparent");
        {
            vsreact::ShadowTree tree;
            tree.applyOpsJson (R"([
                ["create", 1, "view"],
                ["setProps", 1, {"style": {"width": "100%", "height": "100%"}}],
                ["appendChild", 0, 1],
                ["create", 2, "view"],
                ["setProps", 2, {"style": {"width": 100, "height": 100}, "listeners": ["click"]}],
                ["appendChild", 1, 2],
                ["create", 3, "view"],
                ["setProps", 3, {"style": {"position": "absolute", "left": 40, "top": 40, "width": 100, "height": 100}, "listeners": ["click"]}],
                ["appendChild", 1, 3]
            ])");
            tree.computeLayout (300.0f, 300.0f);

            // Overlap region: later sibling (3) paints on top and wins.
            auto* hit = vsreact::hitTest (*tree.root(), { 60.0f, 60.0f });
            expect (hit != nullptr && hit->id == 3);

            // Only node 2's area.
            hit = vsreact::hitTest (*tree.root(), { 10.0f, 10.0f });
            expect (hit != nullptr && hit->id == 2);

            // Node 1 has no listeners — background misses entirely.
            hit = vsreact::hitTest (*tree.root(), { 250.0f, 250.0f });
            expect (hit == nullptr);
        }

        beginTest ("children of interactive parents bubble to the parent");
        {
            vsreact::ShadowTree tree;
            tree.applyOpsJson (R"([
                ["create", 1, "view"],
                ["setProps", 1, {"style": {"width": 100, "height": 40}, "listeners": ["click"]}],
                ["appendChild", 0, 1],
                ["create", 2, "text"],
                ["setProps", 2, {"style": {"fontSize": 12}}],
                ["appendChild", 1, 2]
            ])");
            tree.computeLayout (300.0f, 300.0f);

            // Hitting the (non-interactive) label inside a button hits the button.
            auto* hit = vsreact::hitTest (*tree.root(), { 50.0f, 20.0f });
            expect (hit != nullptr && hit->id == 1);
        }

        beginTest ("overflow hidden clips child hit areas");
        {
            vsreact::ShadowTree tree;
            tree.applyOpsJson (R"([
                ["create", 1, "view"],
                ["setProps", 1, {"style": {"width": 100, "height": 100, "overflow": "hidden"}}],
                ["appendChild", 0, 1],
                ["create", 2, "view"],
                ["setProps", 2, {"style": {"position": "absolute", "left": 50, "top": 50, "width": 200, "height": 200}, "listeners": ["click"]}],
                ["appendChild", 1, 2]
            ])");
            tree.computeLayout (400.0f, 400.0f);

            // Inside both parent and child: hit.
            auto* hit = vsreact::hitTest (*tree.root(), { 80.0f, 80.0f });
            expect (hit != nullptr && hit->id == 2);

            // Child extends past the clipping parent: miss.
            hit = vsreact::hitTest (*tree.root(), { 150.0f, 150.0f });
            expect (hit == nullptr);
        }

        beginTest ("hover-styled nodes are interactive");
        {
            vsreact::ShadowTree tree;
            tree.applyOpsJson (R"([
                ["create", 1, "view"],
                ["setProps", 1, {"style": {"width": 50, "height": 50}, "hoverStyle": {"backgroundColor": "#ff0000"}}],
                ["appendChild", 0, 1]
            ])");
            tree.computeLayout (100.0f, 100.0f);

            auto* hit = vsreact::hitTest (*tree.root(), { 25.0f, 25.0f });
            expect (hit != nullptr && hit->id == 1);
        }

        beginTest ("transformed nodes hit where they paint");
        {
            vsreact::ShadowTree tree;
            tree.applyOpsJson (R"([
                ["create", 1, "view"],
                ["setProps", 1, {"style": {"width": "100%", "height": "100%"}}],
                ["appendChild", 0, 1],
                ["create", 2, "view"],
                ["setProps", 2, {"style": {"position": "absolute", "left": 0, "top": 0,
                                            "width": 60, "height": 60, "translateX": 200},
                                  "listeners": ["click"]}],
                ["appendChild", 1, 2]
            ])");
            tree.computeLayout (300.0f, 300.0f);

            // The node paints at x 200..260 — the hit should follow it there
            // and no longer land at the untransformed rect.
            auto* hit = vsreact::hitTest (*tree.root(), { 230.0f, 30.0f });
            expect (hit != nullptr && hit->id == 2);
            expect (vsreact::hitTest (*tree.root(), { 30.0f, 30.0f }) == nullptr);
        }

        beginTest ("zIndex reorders hits");
        {
            vsreact::ShadowTree tree;
            tree.applyOpsJson (R"([
                ["create", 1, "view"],
                ["setProps", 1, {"style": {"width": "100%", "height": "100%"}}],
                ["appendChild", 0, 1],
                ["create", 2, "view"],
                ["setProps", 2, {"style": {"position": "absolute", "left": 0, "top": 0, "width": 100, "height": 100, "zIndex": 5}, "listeners": ["click"]}],
                ["appendChild", 1, 2],
                ["create", 3, "view"],
                ["setProps", 3, {"style": {"position": "absolute", "left": 0, "top": 0, "width": 100, "height": 100}, "listeners": ["click"]}],
                ["appendChild", 1, 3]
            ])");
            tree.computeLayout (300.0f, 300.0f);

            // Without zIndex node 3 (later sibling) would win; zIndex 5 puts
            // node 2 on top.
            auto* hit = vsreact::hitTest (*tree.root(), { 50.0f, 50.0f });
            expect (hit != nullptr && hit->id == 2);
        }

        beginTest ("focus order walks focusables in tree order and wraps");
        {
            vsreact::ShadowTree tree;
            tree.applyOpsJson (R"([
                ["create", 1, "view"],
                ["setProps", 1, {"style": {"width": "100%", "height": "100%"}}],
                ["appendChild", 0, 1],
                ["create", 2, "view"],
                ["setProps", 2, {"listeners": ["keydown"]}],
                ["appendChild", 1, 2],
                ["create", 3, "view"],
                ["setProps", 3, {"listeners": ["click"]}],
                ["appendChild", 1, 3],
                ["create", 4, "view"],
                ["setProps", 4, {"listeners": ["focus", "keydown"]}],
                ["appendChild", 1, 4]
            ])");
            tree.computeLayout (300.0f, 300.0f);

            expect (! vsreact::isFocusable (*tree.find (3))); // click only
            expect (vsreact::isFocusable (*tree.find (2)));

            auto* first = vsreact::nextFocusable (*tree.root(), 0, false);
            expect (first != nullptr && first->id == 2);

            auto* second = vsreact::nextFocusable (*tree.root(), 2, false);
            expect (second != nullptr && second->id == 4);

            auto* wrapped = vsreact::nextFocusable (*tree.root(), 4, false);
            expect (wrapped != nullptr && wrapped->id == 2);

            auto* back = vsreact::nextFocusable (*tree.root(), 2, true);
            expect (back != nullptr && back->id == 4);
        }

        beginTest ("pointerEvents none is transparent to input (subtree)");
        {
            vsreact::ShadowTree tree;
            tree.applyOpsJson (R"([
                ["create", 1, "view"],
                ["setProps", 1, {"style": {"width": "100%", "height": "100%"}}],
                ["appendChild", 0, 1],
                ["create", 2, "view"],
                ["setProps", 2, {"style": {"position": "absolute", "left": 0, "top": 0, "width": 100, "height": 100}, "listeners": ["click"]}],
                ["appendChild", 1, 2],
                ["create", 3, "view"],
                ["setProps", 3, {"style": {"position": "absolute", "left": 0, "top": 0, "width": 100, "height": 100, "pointerEvents": "none"}}],
                ["appendChild", 1, 3],
                ["create", 4, "view"],
                ["setProps", 4, {"style": {"width": 100, "height": 100}, "listeners": ["click"]}],
                ["appendChild", 3, 4]
            ])");
            tree.computeLayout (300.0f, 300.0f);

            // Node 3 covers node 2 and even has a clickable child — but the
            // whole subtree is click-through, so node 2 underneath wins.
            auto* hit = vsreact::hitTest (*tree.root(), { 50.0f, 50.0f });
            expect (hit != nullptr && hit->id == 2);
        }

        beginTest ("textinput joins the focus order");
        {
            vsreact::ShadowTree tree;
            tree.applyOpsJson (R"([
                ["create", 1, "view"],
                ["setProps", 1, {"style": {"width": "100%", "height": "100%"}}],
                ["appendChild", 0, 1],
                ["create", 2, "view"],
                ["setProps", 2, {"listeners": ["keydown"]}],
                ["appendChild", 1, 2],
                ["create", 3, "textinput"],
                ["setProps", 3, {}],
                ["appendChild", 1, 3]
            ])");
            tree.computeLayout (300.0f, 300.0f);

            expect (vsreact::isFocusable (*tree.find (3)));

            auto* next = vsreact::nextFocusable (*tree.root(), 2, false);
            expect (next != nullptr && next->id == 3);
        }

        beginTest ("Tab skips disabled fields and hidden subtrees and stays in the top overlay");
        {
            vsreact::ShadowTree tree;
            tree.applyOpsJson (R"([
                ["create", 1, "view"], ["setProps", 1, {"listeners":["keydown"]}], ["appendChild", 0, 1],
                ["create", 2, "textinput"], ["setProps", 2, {"disabled":true}], ["appendChild", 0, 2],
                ["create", 3, "view"], ["setProps", 3, {"style":{"visibility":"hidden"}}], ["appendChild", 0, 3],
                ["create", 4, "textinput"], ["appendChild", 3, 4]
            ])");
            expect (vsreact::nextFocusable (*tree.root(), 1, false) == tree.find (1));
            tree.applyOpsJson (R"([
                ["create", 5, "view"], ["setProps", 5, {"listeners":["dismiss"]}], ["appendChild", 0, 5],
                ["create", 6, "textinput"], ["appendChild", 5, 6],
                ["create", 7, "view"], ["setProps", 7, {"listeners":["keydown"]}], ["appendChild", 5, 7]
            ])");
            expect (vsreact::activeOverlay (*tree.root()) == tree.find (5));
            expect (vsreact::nextFocusable (*tree.root(), 1, false) == tree.find (6));
            expect (vsreact::nextFocusable (*tree.root(), 6, true) == tree.find (7));
            expect (vsreact::nextFocusable (*tree.root(), 7, false) == tree.find (6));
        }

        beginTest ("a visible overlay blocks clicks and scrolling outside its own panel");
        {
            vsreact::ShadowTree tree;
            tree.applyOpsJson (R"([
                ["create", 1, "view"], ["setProps", 1, {"listeners":["click"],"style":{"height":160,"width":180,"overflow":"scroll"}}], ["appendChild", 0, 1],
                ["create", 2, "view"], ["setProps", 2, {"listeners":["dismiss"],"style":{"position":"absolute","width":80,"height":60}}], ["appendChild", 0, 2],
                ["create", 3, "view"], ["setProps", 3, {"listeners":["dismiss"],"style":{"visibility":"hidden"}}], ["appendChild", 0, 3]
            ])");
            tree.computeLayout (180, 160);
            expect (vsreact::activeOverlay (*tree.root()) == tree.find (2));
            expect (vsreact::hitTest (*tree.root(), { 130, 90 }) == nullptr);
            expect (vsreact::hitTestScrollable (*tree.root(), { 130, 90 }) == nullptr);
        }

        beginTest ("web key names");
        {
            expect (vsreact::RootView::keyName (juce::KeyPress (juce::KeyPress::upKey)) == "ArrowUp");
            expect (vsreact::RootView::keyName (juce::KeyPress (juce::KeyPress::returnKey)) == "Enter");
            expect (vsreact::RootView::keyName (juce::KeyPress (juce::KeyPress::spaceKey)) == " ");
            expect (vsreact::RootView::keyName (juce::KeyPress ((int) 'A', {}, 'a')) == "a");
        }
    }
};

static HitTestTests hitTestTests;
