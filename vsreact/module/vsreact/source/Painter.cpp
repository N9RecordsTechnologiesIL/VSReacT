#include "Painter.h"
#include "HitTest.h"
#include "TextSelection.h"
#include "Blur.h"
#include "WebpImage.h"
#include "CanvasSurface.h"
#include "ImageRegistry.h" // loadImageSource

#include <juce_gui_basics/juce_gui_basics.h> // Drawable::parseSVGPath

#include <map>

namespace vsreact
{

namespace
{
    juce::Colour interpolateStops (const std::vector<std::pair<float, juce::Colour>>& stops, float t)
    {
        if (t <= stops.front().first)
            return stops.front().second;

        for (size_t i = 1; i < stops.size(); ++i)
        {
            if (t <= stops[i].first)
            {
                const auto span = stops[i].first - stops[i - 1].first;
                const auto local = span > 0.0f ? (t - stops[i - 1].first) / span : 1.0f;
                return stops[i - 1].second.interpolatedWith (stops[i].second, local);
            }
        }

        return stops.back().second;
    }

    /** CSS conic-gradient rendered to an image, cached by size + spec —
        knob sheens repaint every frame, the raster shouldn't. */
    juce::Image conicImage (RenderResources* resources, int width, int height, float startDeg,
                                   const std::vector<std::pair<float, juce::Colour>>& stops)
    {
        juce::String key;
        key << width << "x" << height << "@" << juce::String (startDeg, 1);

        for (const auto& [offset, colour] : stops)
            key << ":" << juce::String (offset, 3) << colour.toString();

        if (resources != nullptr)
            if (auto hit = resources->conics.find (key); hit.isValid())
                return hit;

        juce::Image image (juce::Image::ARGB, juce::jmax (1, width), juce::jmax (1, height), true);
        juce::Image::BitmapData pixels (image, juce::Image::BitmapData::writeOnly);

        const auto cx = width * 0.5f;
        const auto cy = height * 0.5f;

        for (int y = 0; y < image.getHeight(); ++y)
        {
            for (int x = 0; x < image.getWidth(); ++x)
            {
                // CSS convention: 0deg points up, angles run clockwise.
                const auto degrees = juce::radiansToDegrees (
                    std::atan2 ((float) x + 0.5f - cx, cy - ((float) y + 0.5f)));
                const auto t = std::fmod (degrees - startDeg + 720.0f, 360.0f) / 360.0f;
                pixels.setPixelColour (x, y, interpolateStops (stops, t));
            }
        }

        if (resources != nullptr)
            resources->conics.insert (key, image);
        return image;
    }

    /** Renders a box shadow (outer: blurred silhouette clipped to outside the
        shape; inset: blurred ring clipped inside) into a cached ARGB bitmap
        and blits it. juce::DropShadow runs a full Gaussian blur per call, and
        a lit meter wall paid one per segment per frame — the painter's single
        largest cost. Identical geometry (every segment of a meter) now blurs
        once per instance; the key is origin-relative, so position never
        fragments the cache. Falls back to direct drawing for res-less test
        nodes. */
    void drawCachedShadow (juce::Graphics& g, const Node& node, const juce::Path& path,
                           const juce::String& shapeKey,
                           bool inset, juce::Colour colour, float radius,
                           int offsetX, int offsetY)
    {
        // A Gaussian's visible extent is ~2x its radius; the cached bitmap is
        // blitted per frame, so its margin is kept tight rather than the
        // generous clip bound the uncached path used.
        const auto margin = radius * 2.0f + 4.0f
                          + (float) std::abs (offsetX) + (float) std::abs (offsetY);
        const auto area = path.getBounds().expanded (margin).getSmallestIntegerContainer();

        if (area.isEmpty())
            return;

        const juce::DropShadow shadow (colour, juce::roundToInt (radius), { offsetX, offsetY });

        const auto renderInto = [&] (juce::Graphics& target, const juce::Path& local,
                                     juce::Rectangle<int> bounds)
        {
            if (inset)
            {
                // Shadow of the inverse region (a ring around the shape),
                // visible only inside it.
                juce::Path ring;
                ring.setUsingNonZeroWinding (false);
                ring.addRectangle (bounds.toFloat());
                ring.addPath (local);

                juce::Graphics::ScopedSaveState state (target);
                target.reduceClipRegion (local);
                shadow.drawForPath (target, ring);
            }
            else
            {
                // CSS clips an outer shadow to *outside* the border box — a
                // translucent node never shows its own shadow through itself.
                juce::Path outside;
                outside.setUsingNonZeroWinding (false);
                outside.addRectangle (bounds.toFloat());
                outside.addPath (local);

                juce::Graphics::ScopedSaveState state (target);
                target.reduceClipRegion (outside);
                shadow.drawForPath (target, local);
            }
        };

        if (node.res == nullptr)
        {
            renderInto (g, path, area);
            return;
        }

        juce::String key;
        key.preallocateBytes (128);
        key << (inset ? "i|" : "o|") << colour.toString()
            << "|" << juce::String (radius, 2)
            << "|" << offsetX << "," << offsetY
            << "|" << shapeKey;

        auto& cache = node.res->shadows;
        auto found = cache.find (key);

        if (! found.isValid())
        {
            // Only a miss pays for the origin translation and the blur.
            auto local = path;
            local.applyTransform (juce::AffineTransform::translation ((float) -area.getX(),
                                                                      (float) -area.getY()));

            found = juce::Image (juce::Image::ARGB, area.getWidth(), area.getHeight(), true);
            juce::Graphics ig (found);
            renderInto (ig, local, found.getBounds());
            cache.insert (key, found);
        }

        g.drawImageAt (found, area.getX(), area.getY());
    }

    void fillGradient (juce::Graphics& g, const juce::Path& path,
                       juce::Rectangle<float> frame, const Style::Gradient& gradient, RenderResources* resources)
    {
        juce::Graphics::ScopedSaveState save (g);
        g.reduceClipRegion (path);

        if (gradient.type == Style::Gradient::Type::conic)
        {
            g.setImageResamplingQuality (juce::Graphics::highResamplingQuality);
            g.drawImage (conicImage (resources, juce::roundToInt (frame.getWidth()),
                                     juce::roundToInt (frame.getHeight()),
                                     gradient.angle, gradient.stops),
                         frame, juce::RectanglePlacement::stretchToFit);
            return;
        }

        juce::ColourGradient fill;

        if (gradient.type == Style::Gradient::Type::radial)
        {
            // CSS default: ellipse to the farthest corner. JUCE gradients are
            // circular, so render a circle and squash it to the frame.
            const auto radius = frame.getWidth() * 0.5f * juce::MathConstants<float>::sqrt2;
            fill = juce::ColourGradient (gradient.stops.front().second, frame.getCentreX(), frame.getCentreY(),
                                         gradient.stops.back().second, frame.getCentreX() + radius, frame.getCentreY(),
                                         true);
            g.addTransform (juce::AffineTransform::scale (1.0f, frame.getHeight() / juce::jmax (1.0f, frame.getWidth()),
                                                          frame.getCentreX(), frame.getCentreY()));
        }
        else
        {
            // CSS linear: 0deg points up, clockwise; the line spans the
            // rect's projection so the first/last stops land on the edges.
            const auto radians = juce::degreesToRadians (gradient.angle);
            const auto dx = std::sin (radians);
            const auto dy = -std::cos (radians);
            const auto halfLength = 0.5f * (std::abs (frame.getWidth() * dx)
                                            + std::abs (frame.getHeight() * dy));
            const juce::Point<float> centre = frame.getCentre();
            fill = juce::ColourGradient (gradient.stops.front().second,
                                         centre.x - dx * halfLength, centre.y - dy * halfLength,
                                         gradient.stops.back().second,
                                         centre.x + dx * halfLength, centre.y + dy * halfLength,
                                         false);
        }

        for (size_t i = 1; i + 1 < gradient.stops.size(); ++i)
            fill.addColour (gradient.stops[i].first, gradient.stops[i].second);

        g.setGradientFill (fill);
        g.fillRect (gradient.type == Style::Gradient::Type::radial
                        ? frame.withSizeKeepingCentre (frame.getWidth() * 2.0f, frame.getWidth() * 2.0f)
                        : frame);
    }
}

juce::Path Painter::roundedRectPath (juce::Rectangle<float> r,
                                     float tl, float tr, float br, float bl)
{
    const auto maxRadius = juce::jmin (r.getWidth(), r.getHeight()) * 0.5f;
    tl = juce::jlimit (0.0f, maxRadius, tl);
    tr = juce::jlimit (0.0f, maxRadius, tr);
    br = juce::jlimit (0.0f, maxRadius, br);
    bl = juce::jlimit (0.0f, maxRadius, bl);

    juce::Path p;

    if (tl <= 0.0f && tr <= 0.0f && br <= 0.0f && bl <= 0.0f)
    {
        p.addRectangle (r);
        return p;
    }

    using Constants = juce::MathConstants<float>;

    p.startNewSubPath (r.getX() + tl, r.getY());
    p.lineTo (r.getRight() - tr, r.getY());

    if (tr > 0.0f)
        p.addArc (r.getRight() - 2.0f * tr, r.getY(), 2.0f * tr, 2.0f * tr,
                  0.0f, Constants::halfPi);

    p.lineTo (r.getRight(), r.getBottom() - br);

    if (br > 0.0f)
        p.addArc (r.getRight() - 2.0f * br, r.getBottom() - 2.0f * br, 2.0f * br, 2.0f * br,
                  Constants::halfPi, Constants::pi);

    p.lineTo (r.getX() + bl, r.getBottom());

    if (bl > 0.0f)
        p.addArc (r.getX(), r.getBottom() - 2.0f * bl, 2.0f * bl, 2.0f * bl,
                  Constants::pi, Constants::pi * 1.5f);

    p.lineTo (r.getX(), r.getY() + tl);

    if (tl > 0.0f)
        p.addArc (r.getX(), r.getY(), 2.0f * tl, 2.0f * tl,
                  Constants::pi * 1.5f, Constants::twoPi);

    p.closeSubPath();
    return p;
}

namespace
{
    // Set while paint() targets an image buffer; backdrop nodes sample it.
    // Painting is message-thread-only, so a file-static is safe.
    const juce::Image* activeCanvas = nullptr;
}

void Painter::paint (juce::Graphics& g, const Node& root)
{
    for (const auto* child : paintOrdered (root.children))
        paintNode (g, *child);
}

void Painter::paint (juce::Graphics& g, const Node& root, const juce::Image& canvas)
{
    activeCanvas = &canvas;
    paint (g, root);
    activeCanvas = nullptr;
}

bool Painter::treeHasBackdrop (const Node& node)
{
    static const juce::Identifier key ("backdropBlurRadius");

    if (node.style.has (key) || node.hoverStyle.has (key)
        || node.activeStyle.has (key) || node.focusStyle.has (key))
        return true;

    for (const auto* child : node.children)
        if (treeHasBackdrop (*child))
            return true;

    return false;
}

void Painter::paintBlurred (juce::Graphics& g, const Node& node, int radius)
{
    // CSS filter: blur() — render the node and its subtree offscreen, blur,
    // composite. Padded so the blur has room to bleed past the frame.
    const auto bounds = node.frame.getSmallestIntegerContainer().expanded (radius * 2);

    if (bounds.isEmpty())
        return;

    juce::Image offscreen (juce::Image::ARGB, bounds.getWidth(), bounds.getHeight(), true);

    {
        juce::Graphics offscreenGraphics (offscreen);
        offscreenGraphics.setOrigin (-bounds.getPosition());
        paintNode (offscreenGraphics, node, true);
    }

    stackBlur (offscreen, radius);
    g.drawImageAt (offscreen, bounds.getX(), bounds.getY());
}

void Painter::paintNode (juce::Graphics& g, const Node& node, bool skipOwnBlur)
{
    if (node.type == "rawtext" || node.type == "svgpath")
        return;   // painted by their text / svg parent

    Style scratch;
    const auto& style = node.effectiveStyle (scratch);
    const auto alpha = juce::jlimit (0.0f, 1.0f, style.opacity());

    if (alpha <= 0.0f || node.frame.isEmpty())
        return;

    // CSS visibility: hidden — keeps layout, paints nothing (subtree too).
    if (style.getString ("visibility") == "hidden")
        return;

    if (! skipOwnBlur)
    {
        if (const auto blurRadius = juce::roundToInt (style.getFloat ("blurRadius", 0.0f));
            blurRadius > 0)
        {
            paintBlurred (g, node, blurRadius);
            return;
        }
    }

    juce::Graphics::ScopedSaveState save (g);

    const bool needsLayer = alpha < 1.0f;

    if (needsLayer)
        g.beginTransparencyLayer (alpha);

    // Paint-time transform about the frame centre; children inherit. Layout
    // and hit rectangles stay untransformed (documented).
    if (style.hasTransform())
        g.addTransform (style.transformFor (node.frame));

    // clipPolygon ([x,y,x,y,… in % of the frame], CSS clip-path: polygon())
    // replaces the rounded rect as the node's shape.
    juce::Path path;

    // Only shadowed nodes need a key. Omit position to share across caps.
    juce::String shadowShapeKey;
    const bool castsShadow = style.has ("shadowColor") || style.has ("insetShadowColor")
                          || style.has ("boxShadow");

    if (const auto* polygon = style.values.getVarPointer ("clipPolygon");
        polygon != nullptr && polygon->isArray() && polygon->getArray()->size() >= 6)
    {
        const auto& points = *polygon->getArray();

        for (int i = 0; i + 1 < points.size(); i += 2)
        {
            const auto x = node.frame.getX() + node.frame.getWidth() * (float) (double) points[i] / 100.0f;
            const auto y = node.frame.getY() + node.frame.getHeight() * (float) (double) points[i + 1] / 100.0f;

            if (i == 0)
                path.startNewSubPath (x, y);
            else
                path.lineTo (x, y);
        }

        path.closeSubPath();

        if (castsShadow)
        {
            shadowShapeKey << "p" << juce::String (node.frame.getWidth(), 2)
                           << "x" << juce::String (node.frame.getHeight(), 2);
            for (const auto& point : points)
                shadowShapeKey << "," << point.toString();
        }
    }
    else
    {
        const auto tl = style.cornerRadius (0), tr = style.cornerRadius (1);
        const auto br = style.cornerRadius (2), bl = style.cornerRadius (3);
        path = roundedRectPath (node.frame, tl, tr, br, bl);

        if (castsShadow)
            shadowShapeKey << "r" << juce::String (node.frame.getWidth(), 2)
                           << "x" << juce::String (node.frame.getHeight(), 2)
                           << "," << juce::String (tl, 2) << "," << juce::String (tr, 2)
                           << "," << juce::String (br, 2) << "," << juce::String (bl, 2);
    }

    // Both flavours render through drawCachedShadow: outer is clipped to
    // outside the border box (a translucent node never shows its own shadow
    // through itself), inset is the blurred inverse ring clipped inside.
    // Shared by the legacy shadow*/insetShadow* keys and the boxShadow array.
    const auto drawOuterShadow = [&g, &path, &node, &shadowShapeKey] (juce::Colour colour, float radius,
                                                                      int offsetX, int offsetY)
    {
        drawCachedShadow (g, node, path, shadowShapeKey, false, colour, radius, offsetX, offsetY);
    };

    const auto drawInsetShadow = [&g, &path, &node, &shadowShapeKey] (juce::Colour colour, float radius,
                                                                      int offsetX, int offsetY)
    {
        drawCachedShadow (g, node, path, shadowShapeKey, true, colour, radius, offsetX, offsetY);
    };

    if (const auto shadowColor = style.getColour ("shadowColor"))
    {
        drawOuterShadow (*shadowColor,
                         style.getFloat ("shadowRadius", 4.0f),
                         juce::roundToInt (style.getFloat ("shadowOffsetX", 0.0f)),
                         juce::roundToInt (style.getFloat ("shadowOffsetY", 0.0f)));
    }

    // boxShadow: [{ color, radius, offsetX, offsetY, inset? }, …] — CSS stacks
    // multiple shadows on one node. Outer entries paint behind the background
    // here; inset entries paint over it below. Last array entry is drawn first
    // (underneath), matching CSS paint order.
    if (const auto* box = style.values.getVarPointer ("boxShadow");
        box != nullptr && box->isArray())
    {
        const auto& entries = *box->getArray();

        for (int i = entries.size() - 1; i >= 0; --i)
        {
            const auto& e = entries.getReference (i);

            if (! e.isObject() || (bool) e.getProperty ("inset", false))
                continue;

            if (const auto col = parseCssColor (e.getProperty ("color", "#000000").toString()))
            {
                drawOuterShadow (*col,
                                 (float) (double) e.getProperty ("radius", 4.0),
                                 juce::roundToInt ((float) (double) e.getProperty ("offsetX", 0.0)),
                                 juce::roundToInt ((float) (double) e.getProperty ("offsetY", 0.0)));
            }
        }
    }

    // CSS backdrop-filter: blur() — sample what's already painted beneath
    // this node from the frame buffer, blur it, and lay it down clipped to
    // the node's shape; the (usually translucent) background then tints it.
    if (const auto backdropRadius = juce::roundToInt (style.getFloat ("backdropBlurRadius", 0.0f));
        backdropRadius > 0 && activeCanvas != nullptr)
    {
        // The canvas holds screen-space pixels: the frame minus any
        // ancestor scroll (transforms are not compensated — documented).
        const auto scroll = node.accumulatedAncestorScroll();
        const auto screenRect = node.frame.translated (-scroll.x, -scroll.y)
                                    .getSmallestIntegerContainer();
        const auto region = screenRect.getIntersection (activeCanvas->getBounds());

        if (! region.isEmpty())
        {
            // The canvas must be a SoftwareImageType image — native images
            // don't reliably expose in-flight writes while a Graphics is
            // attached (RootView::paint creates the right kind).
            auto sample = activeCanvas->getClippedImage (region).createCopy();
            stackBlur (sample, backdropRadius);

            juce::Graphics::ScopedSaveState backdropState (g);
            g.reduceClipRegion (path);
            g.drawImageAt (sample,
                           node.frame.getSmallestIntegerContainer().getX()
                               + (region.getX() - screenRect.getX()),
                           node.frame.getSmallestIntegerContainer().getY()
                               + (region.getY() - screenRect.getY()));
        }
    }

    // Gradient parsing (colour strings per stop) used to run per node per
    // frame; the parsed form is cached per instance, keyed on the stops
    // array's identity plus type/angle — prop patches keep untouched vars
    // alive, so the key only changes when the gradient actually did.
    Style::Gradient gradientScratch;
    const Style::Gradient* gradient = nullptr;

    if (node.res != nullptr)
    {
        if (const auto* stops = style.values.getVarPointer ("gradientStops");
            stops != nullptr && stops->isArray())
        {
            const auto key = juce::String ((juce::int64) (juce::pointer_sized_int) stops->getArray())
                           + "|" + style.getString ("gradientType")
                           + "|" + juce::String (style.getFloat ("gradientAngle", -1000.0f), 2);

            auto& cache = node.res->gradients;
            auto found = cache.find (key);

            if (found == cache.end())
            {
                if (const auto parsed = style.gradient())
                {
                    if (cache.size() > 256)
                        cache.erase (cache.begin());

                    found = cache.emplace (key, RenderResources::ParsedGradient { *stops, *parsed }).first;
                }
            }

            if (found != cache.end())
                gradient = &found->second.value;
        }
        else if (const auto parsed = style.gradient()) // gradientFrom/Via/To shorthands
        {
            gradientScratch = *parsed;
            gradient = &gradientScratch;
        }
    }
    else if (const auto parsed = style.gradient())
    {
        gradientScratch = *parsed;
        gradient = &gradientScratch;
    }

    if (gradient != nullptr)
    {
        fillGradient (g, path, node.frame, *gradient, node.res);
    }
    else if (const auto background = style.getColour ("backgroundColor"))
    {
        g.setColour (*background);
        g.fillPath (path);
    }

    // backgroundLayers: [{ …gradient spec | backgroundColor }, …] — stacked
    // fills painted in array order (last entry on top), each reusing the same
    // gradient/colour parsing as the primary background. Lets one node carry
    // the multi-layer metallic caps the reference art uses. Each layer's
    // Style::fromVar + parse also ran per frame — cached per instance, keyed
    // on the layers array's identity.
    if (const auto* layers = style.values.getVarPointer ("backgroundLayers");
        layers != nullptr && layers->isArray())
    {
        const auto paintLayer = [&] (const RenderResources::BackgroundLayer& layer)
        {
            if (layer.gradient)
                fillGradient (g, path, node.frame, *layer.gradient, node.res);
            else if (layer.colour)
            {
                g.setColour (*layer.colour);
                g.fillPath (path);
            }
        };

        const auto parseLayer = [] (const juce::var& layer)
        {
            const auto ls = Style::fromVar (layer);
            RenderResources::BackgroundLayer parsed;
            parsed.gradient = ls.gradient();
            parsed.colour = ls.getColour ("backgroundColor");
            return parsed;
        };

        if (node.res != nullptr)
        {
            auto& cache = node.res->backgroundLayers;
            auto found = cache.find (layers->getArray());

            if (found == cache.end())
            {
                if (cache.size() > 128)
                    cache.erase (cache.begin());

                std::vector<RenderResources::BackgroundLayer> parsed;
                for (const auto& layer : *layers->getArray())
                    parsed.push_back (parseLayer (layer));

                found = cache.emplace (layers->getArray(), RenderResources::ParsedLayers { *layers, std::move (parsed) }).first;
            }

            for (const auto& layer : found->second.values)
                paintLayer (layer);
        }
        else
        {
            for (const auto& layer : *layers->getArray())
                paintLayer (parseLayer (layer));
        }
    }

    if (const auto insetColor = style.getColour ("insetShadowColor"))
    {
        drawInsetShadow (*insetColor,
                         style.getFloat ("insetShadowRadius", 4.0f),
                         juce::roundToInt (style.getFloat ("insetShadowOffsetX", 0.0f)),
                         juce::roundToInt (style.getFloat ("insetShadowOffsetY", 0.0f)));
    }

    // Inset entries of the boxShadow array (over the background, clipped in).
    if (const auto* box = style.values.getVarPointer ("boxShadow");
        box != nullptr && box->isArray())
    {
        const auto& entries = *box->getArray();

        for (int i = entries.size() - 1; i >= 0; --i)
        {
            const auto& e = entries.getReference (i);

            if (! e.isObject() || ! (bool) e.getProperty ("inset", false))
                continue;

            if (const auto col = parseCssColor (e.getProperty ("color", "#000000").toString()))
            {
                drawInsetShadow (*col,
                                 (float) (double) e.getProperty ("radius", 4.0),
                                 juce::roundToInt ((float) (double) e.getProperty ("offsetX", 0.0)),
                                 juce::roundToInt ((float) (double) e.getProperty ("offsetY", 0.0)));
            }
        }
    }

    if (style.hasPerSideBorder())
    {
        // Per-side widths paint as square strips (corner radii ignored).
        if (const auto borderColor = style.getColour ("borderColor"))
        {
            const auto f = node.frame;
            const auto top = style.borderSideWidth (0);
            const auto right = style.borderSideWidth (1);
            const auto bottom = style.borderSideWidth (2);
            const auto left = style.borderSideWidth (3);

            g.setColour (*borderColor);

            if (top > 0.0f)    g.fillRect (f.withHeight (top));
            if (bottom > 0.0f) g.fillRect (f.withTop (f.getBottom() - bottom));
            if (left > 0.0f)   g.fillRect (f.withWidth (left));
            if (right > 0.0f)  g.fillRect (f.withLeft (f.getRight() - right));
        }
    }
    else if (const auto borderWidth = style.getFloat ("borderWidth", 0.0f); borderWidth > 0.0f)
    {
        if (const auto borderColor = style.getColour ("borderColor"))
        {
            const auto inset = borderWidth * 0.5f;
            auto borderPath = roundedRectPath (node.frame.reduced (inset),
                                               style.cornerRadius (0) - inset,
                                               style.cornerRadius (1) - inset,
                                               style.cornerRadius (2) - inset,
                                               style.cornerRadius (3) - inset);

            // CSS border-style dashed / dotted (solid is the default).
            const auto borderStyle = style.getString ("borderStyle");

            if (borderStyle == "dashed" || borderStyle == "dotted")
            {
                const float dash = borderStyle == "dotted" ? borderWidth
                                                           : borderWidth * 2.5f;
                const float lengths[] = { dash, juce::jmax (1.0f, borderWidth * 1.5f) };

                juce::Path dashed;
                juce::PathStrokeType (borderWidth).createDashedStroke (dashed, borderPath,
                                                                       lengths, 2);
                g.setColour (*borderColor);
                g.fillPath (dashed);
            }
            else
            {
                g.setColour (*borderColor);
                g.strokePath (borderPath, juce::PathStrokeType (borderWidth));
            }
        }
    }

    // Arc ring (knob track + value) centred in the node.
    if (style.has ("arcTrackColor") || style.has ("arcColor"))
    {
        const auto thickness = style.getFloat ("arcThickness", 4.0f);
        const auto radius = juce::jmin (node.frame.getWidth(), node.frame.getHeight()) * 0.5f
                          - thickness * 0.5f;

        // Rounded caps read as capsule blobs on short slices; arcCap "butt"
        // makes radial ticks and dashes possible.
        const auto cap = style.getString ("arcCap") == "butt"
                       ? juce::PathStrokeType::butt
                       : juce::PathStrokeType::rounded;

        const auto drawArc = [&] (juce::Colour colour, float fromDeg, float toDeg)
        {
            if (toDeg <= fromDeg + 0.01f || radius <= 0.0f)
                return;

            juce::Path arc;
            arc.addCentredArc (node.frame.getCentreX(), node.frame.getCentreY(),
                               radius, radius, 0.0f,
                               juce::degreesToRadians (fromDeg),
                               juce::degreesToRadians (toDeg),
                               true);
            g.setColour (colour);
            g.strokePath (arc, juce::PathStrokeType (thickness,
                                                     juce::PathStrokeType::curved,
                                                     cap));
        };

        const auto arcStart = style.getFloat ("arcStart", -135.0f);

        if (const auto track = style.getColour ("arcTrackColor"))
            drawArc (*track, arcStart, style.getFloat ("arcEnd", 135.0f));

        if (const auto value = style.getColour ("arcColor"))
            drawArc (*value,
                     style.getFloat ("arcValueStart", arcStart), // bipolar knobs sweep from centre
                     style.getFloat ("arcValueEnd", arcStart));
    }

    if (node.type == "text")
        paintText (g, node, style);
    else if (node.type == "image")
        paintImage (g, node, style);
    else if (node.type == "svg")
        paintSvg (g, node);
    else if (node.type == "canvas")
        paintCanvas (g, node);

    const bool scrollable = node.isScrollable();

    if (style.overflowHidden() || scrollable)
        g.reduceClipRegion (path);

    const auto ordered = paintOrdered (node.children);

    if (scrollable && (node.scrollY != 0.0f || node.scrollX != 0.0f))
    {
        juce::Graphics::ScopedSaveState scrollState (g);
        g.addTransform (juce::AffineTransform::translation (-node.scrollX, -node.scrollY));

        for (const auto* child : ordered)
            paintNode (g, *child);
    }
    else
    {
        for (const auto* child : ordered)
            paintNode (g, *child);
    }

    // Draw after the children so even opaque knob faces and white keys
    // have a visible keyboard indicator. Never change the Yoga box on focus.
    if (node.focused && node.focusVisible && node.frame.getWidth() > 4 && node.frame.getHeight() > 4)
    {
        const auto ring = node.frame.reduced (2.0f);
        const auto radius = juce::jmin (style.getFloat ("borderRadius", 4.0f),
                                       ring.getWidth() * 0.5f, ring.getHeight() * 0.5f);
        g.setColour (juce::Colour (0xe0000000));
        g.drawRoundedRectangle (ring, radius, 3.5f);
        g.setColour (juce::Colours::white);
        g.drawRoundedRectangle (ring, radius, 1.5f);
    }

    // Scrollbar thumbs.
    if (scrollable)
    {
        if (const auto extent = node.maxScroll(); extent > 0.0f)
        {
            const auto frameH = node.frame.getHeight();
            const auto thumbH = juce::jmax (24.0f, frameH * frameH / node.contentHeight());
            const auto thumbY = node.frame.getY()
                              + (node.scrollY / extent) * (frameH - thumbH);

            g.setColour (juce::Colour (0x30ffffff));
            g.fillRoundedRectangle (node.frame.getRight() - 5.0f, thumbY, 3.0f, thumbH, 1.5f);
        }

        if (const auto extent = node.maxScrollX(); extent > 0.0f)
        {
            const auto frameW = node.frame.getWidth();
            const auto thumbW = juce::jmax (24.0f, frameW * frameW / node.contentWidth());
            const auto thumbX = node.frame.getX()
                              + (node.scrollX / extent) * (frameW - thumbW);

            g.setColour (juce::Colour (0x30ffffff));
            g.fillRoundedRectangle (thumbX, node.frame.getBottom() - 5.0f, thumbW, 3.0f, 1.5f);
        }
    }

    if (needsLayer)
        g.endTransparencyLayer();
}

void Painter::paintText (juce::Graphics& g, const Node& node, const Style& style)
{
    // CSS text-transform lives in TextSelection::visibleText so selection
    // geometry and painted glyphs always agree.
    const auto text = TextSelection::visibleText (node, style);

    if (text.isEmpty())
        return;

    const auto font = style.font (node.res != nullptr ? &node.res->fonts : nullptr);
    const auto colour = style.getColour ("color").value_or (juce::Colours::white);
    const bool strike = style.getString ("textDecoration") == "line-through";
    const auto maxLines = (int) style.getFloat ("numberOfLines", 0.0f);

    // textStroke (CSS paint-order: stroke — a dark outline under the fill) and
    // textLength (scale a single line horizontally to a fixed width, like SVG
    // textLength/lengthAdjust) both need a glyph path, so they share one
    // single-line branch. Readouts painted over reference art use these.
    const auto strokeColour = style.getColour ("textStrokeColor");
    const auto strokeWidth = style.getFloat ("textStrokeWidth", 0.0f);
    const auto textLength = style.getFloat ("textLength", 0.0f);
    const bool glyphBranch = maxLines <= 0
                          && (textLength > 0.0f || (strokeColour && strokeWidth > 0.0f));

    if (glyphBranch)
    {
        // Extracting glyph outlines is expensive — especially from a registered
        // OTF — and a readout-heavy panel does it for every Text node on every
        // repaint. Cache the untransformed path (baseline at y=0) per
        // typeface/text/size in the instance's resources (never a process
        // global: instances would thrash each other's eviction); only the
        // cheap per-frame transform varies.
        RenderResources::Outline built;
        const RenderResources::Outline* outline = nullptr;

        const auto buildOutline = [&font, &text]
        {
            juce::GlyphArrangement glyphs;
            glyphs.addLineOfText (font, text, 0.0f, 0.0f); // baseline at y=0

            RenderResources::Outline result;
            result.box = glyphs.getBoundingBox (0, -1, true);
            glyphs.createPath (result.path);
            return result;
        };

        if (node.res != nullptr)
        {
            auto& outlineCache = node.res->glyphOutlines;

            const auto key = juce::String ((juce::int64) (juce::pointer_sized_int) font.getTypefacePtr().get())
                           + "|" + juce::String (font.getHeight(), 2) + "|" + text;

            auto cached = outlineCache.find (key);

            if (cached == outlineCache.end())
            {
                // At capacity, evict one entry rather than the whole map:
                // clearing would re-extract every hot outline next frame.
                if (outlineCache.size() > 512)
                    outlineCache.erase (outlineCache.begin());

                cached = outlineCache.emplace (key, buildOutline()).first;
            }

            outline = &cached->second;
        }
        else
        {
            built = buildOutline(); // hand-built test node — no cache to use
            outline = &built;
        }

        const auto box = outline->box;
        const auto naturalW = box.getWidth();
        const auto scaleX = (textLength > 0.0f && naturalW > 0.0f) ? textLength / naturalW : 1.0f;
        const auto drawnW = naturalW * scaleX;

        // Horizontal anchor within the frame from textAlign; readouts centre.
        const auto flags = style.textAlign().getFlags();
        float leftX = node.frame.getX();
        if (flags & juce::Justification::horizontallyCentred)
            leftX = node.frame.getCentreX() - drawnW * 0.5f;
        else if (flags & juce::Justification::right)
            leftX = node.frame.getRight() - drawnW;

        // Scale about the glyph box's left edge, then place it: box left → leftX,
        // box vertical centre → frame centre.
        const auto transform =
            juce::AffineTransform::translation (-box.getX(), -box.getCentreY())
                .scaled (scaleX, 1.0f)
                .translated (leftX, node.frame.getCentreY());

        auto glyphPath = outline->path;   // copy the cached outline
        glyphPath.applyTransform (transform);

        if (const auto glowColor = style.getColour ("textShadowColor"))
        {
            const juce::DropShadow shadow (*glowColor,
                juce::roundToInt (style.getFloat ("textShadowRadius", 3.0f)),
                { juce::roundToInt (style.getFloat ("textShadowOffsetX", 0.0f)),
                  juce::roundToInt (style.getFloat ("textShadowOffsetY", 0.0f)) });
            shadow.drawForPath (g, glyphPath);
        }

        if (strokeColour && strokeWidth > 0.0f)
        {
            g.setColour (*strokeColour);
            g.strokePath (glyphPath, juce::PathStrokeType (strokeWidth));
        }

        g.setColour (colour);
        g.fillPath (glyphPath);
        return;
    }

    // numberOfLines clamps and truncates with an ellipsis (CSS truncate /
    // line-clamp) via fitted glyphs; the default path wraps freely.
    if (maxLines > 0)
    {
        const juce::Justification just (style.textAlign().getFlags()
                                        | juce::Justification::verticallyCentred);

        juce::GlyphArrangement glyphs;
        glyphs.addFittedText (font, text,
                              node.frame.getX(), node.frame.getY(),
                              node.frame.getWidth(), node.frame.getHeight(),
                              just, maxLines, 1.0f);

        if (const auto glowColor = style.getColour ("textShadowColor"))
        {
            juce::Path glyphPath;
            glyphs.createPath (glyphPath);

            const juce::DropShadow shadow (*glowColor,
                                           juce::roundToInt (style.getFloat ("textShadowRadius", 3.0f)),
                                           { juce::roundToInt (style.getFloat ("textShadowOffsetX", 0.0f)),
                                             juce::roundToInt (style.getFloat ("textShadowOffsetY", 0.0f)) });
            shadow.drawForPath (g, glyphPath);
        }

        g.setColour (colour);
        glyphs.draw (g);

        if (strike)
        {
            const auto box = glyphs.getBoundingBox (0, -1, true);
            g.fillRect (box.getX(), box.getCentreY() - font.getHeight() * 0.03f,
                        box.getWidth(), juce::jmax (1.0f, font.getHeight() * 0.06f));
        }

        return;
    }

    // Shaping static labels on every meter tick costs more than drawing
    // them. Keep only the current run, released when its node goes away.
    const auto lineHeight = style.getFloat ("lineHeight", 0.0f);
    const auto align = style.textAlign();
    auto& label = node.labelLayout;

    if (! label || label->text != text || label->font != font || label->colour != colour
        || label->alignment != align.getFlags() || label->width != node.frame.getWidth()
        || label->lineHeight != lineHeight)
    {
        juce::AttributedString attributed;
        attributed.setText (text);
        attributed.setFont (font);
        attributed.setColour (colour);
        attributed.setJustification (align);

        if (lineHeight > 0.0f)
            attributed.setLineSpacing (juce::jmax (0.0f, lineHeight - font.getHeight()));

        label = std::make_shared<Node::LabelLayout> (text, font, colour, align.getFlags(),
                                                      node.frame.getWidth(), lineHeight);
        label->layout.createLayout (attributed, label->width);
    }

    const auto& layout = label->layout;
    const auto y = node.frame.getY()
                 + juce::jmax (0.0f, (node.frame.getHeight() - layout.getHeight()) * 0.5f);

    // Selection highlight under everything (userSelect:"text" nodes).
    if (node.selEnd > node.selStart)
    {
        g.setColour (style.getColour ("selectionColor").value_or (juce::Colour (0x593390ff)));

        for (const auto& rect : TextSelection::selectionRects (node, node.selStart, node.selEnd))
            g.fillRect (rect);
    }

    // Glyph-shaped glow (CSS text-shadow), drawn under the fill.
    if (const auto glowColor = style.getColour ("textShadowColor"))
    {
        juce::GlyphArrangement glyphs;
        glyphs.addFittedText (font, text,
                              node.frame.getX(), y, node.frame.getWidth(), layout.getHeight(),
                              style.textAlign(), juce::jmax (2, layout.getNumLines()));

        juce::Path glyphPath;
        glyphs.createPath (glyphPath);

        const juce::DropShadow shadow (*glowColor,
                                       juce::roundToInt (style.getFloat ("textShadowRadius", 3.0f)),
                                       { juce::roundToInt (style.getFloat ("textShadowOffsetX", 0.0f)),
                                         juce::roundToInt (style.getFloat ("textShadowOffsetY", 0.0f)) });
        shadow.drawForPath (g, glyphPath);
    }

    layout.draw (g, { node.frame.getX(), y, node.frame.getWidth(), layout.getHeight() });

    if (strike)
    {
        g.setColour (colour);

        for (int i = 0; i < layout.getNumLines(); ++i)
        {
            const auto& line = layout.getLine (i);
            float lineWidth = 0.0f;

            for (const auto* run : line.runs)
                for (const auto& glyph : run->glyphs)
                    lineWidth = juce::jmax (lineWidth, glyph.anchor.x + glyph.width);

            if (lineWidth <= 0.0f)
                continue;

            g.fillRect (node.frame.getX() + line.lineOrigin.x,
                        y + line.lineOrigin.y - line.ascent * 0.3f,
                        lineWidth, juce::jmax (1.0f, font.getHeight() * 0.06f));
        }
    }
}

void Painter::paintSvg (juce::Graphics& g, const Node& node)
{
    const auto viewBox = node.props["viewBox"].toString();
    const auto tokens = juce::StringArray::fromTokens (viewBox, " ,", {});

    if (tokens.size() != 4 || node.frame.isEmpty())
        return;

    const auto viewWidth = tokens[2].getFloatValue();
    const auto viewHeight = tokens[3].getFloatValue();

    if (viewWidth <= 0.0f || viewHeight <= 0.0f)
        return;

    const auto scaleX = node.frame.getWidth() / viewWidth;
    const auto scaleY = node.frame.getHeight() / viewHeight;
    const auto strokeScale = (scaleX + scaleY) * 0.5f;
    const auto transform = juce::AffineTransform::translation (-tokens[0].getFloatValue(),
                                                               -tokens[1].getFloatValue())
                               .scaled (scaleX, scaleY)
                               .translated (node.frame.getX(), node.frame.getY());

    for (const auto* child : node.children)
    {
        if (child->type != "svgpath")
            continue;

        const auto d = child->props["d"].toString();

        if (d.isEmpty())
            continue;

        auto& geometry = child->svgGeometry;
        if (! geometry || geometry->data != d || geometry->frame != node.frame || geometry->viewBox != viewBox)
        {
            geometry = std::make_shared<Node::SvgGeometry>();
            geometry->data = d;
            geometry->viewBox = viewBox;
            geometry->frame = node.frame;
            geometry->path = juce::Drawable::parseSVGPath (d);
            geometry->path.applyTransform (transform);
        }

        auto& path = geometry->path;
        path.setUsingNonZeroWinding (child->props["fillRule"].toString() != "evenodd");

        // SVG defaults: fill black unless told otherwise; "none" skips.
        const auto& fill = child->props["fill"];
        if (fill.isObject())
        {
            if (const auto gradient = Style::fromVar (fill).gradient())
                fillGradient (g, path, node.frame, *gradient, node.res);
        }
        else if (const auto colour = fill.toString(); colour != "none")
        {
            g.setColour (parseCssColor (colour).value_or (juce::Colours::black));
            g.fillPath (path);
        }

        const auto& paint = child->props["stroke"];
        const auto stroke = parseCssColor (paint.toString());
        if (stroke || paint.isObject())
        {
            const auto strokeWidth = child->props.hasProperty ("strokeWidth")
                                   ? (float) (double) child->props["strokeWidth"]
                                   : 1.0f;

            const auto capName = child->props["strokeCap"].toString();
            const auto joinName = child->props["strokeJoin"].toString();

            const juce::PathStrokeType strokeType (
                strokeWidth * strokeScale,
                joinName == "round" ? juce::PathStrokeType::curved
                : joinName == "bevel" ? juce::PathStrokeType::beveled
                                      : juce::PathStrokeType::mitered,
                capName == "round" ? juce::PathStrokeType::rounded
                : capName == "square" ? juce::PathStrokeType::square
                                      : juce::PathStrokeType::butt);

            const auto gradient = paint.isObject() ? Style::fromVar (paint).gradient() : std::nullopt;
            if (stroke)
                g.setColour (*stroke);
            else if (! gradient)
                continue;

            const auto dashTokens = juce::StringArray::fromTokens (
                child->props["strokeDash"].toString(), " ,", {});

            if (dashTokens.size() >= 2)
            {
                juce::Array<float> lengths;

                for (const auto& token : dashTokens)
                    lengths.add (juce::jmax (0.1f, token.getFloatValue() * strokeScale));

                juce::Path dashed;
                strokeType.createDashedStroke (dashed, path,
                                               lengths.getRawDataPointer(), lengths.size());
                if (gradient)
                    fillGradient (g, dashed, node.frame, *gradient, node.res);
                else
                    g.fillPath (dashed);
            }
            else if (gradient)
            {
                juce::Path outline;
                strokeType.createStrokedPath (outline, path);
                fillGradient (g, outline, node.frame, *gradient, node.res);
            }
            else
            {
                g.strokePath (path, strokeType);
            }
        }
    }
}

juce::Image Painter::decodeDataUriImage (const juce::String& source)
{
    // data:image/png;base64,<payload> — PNG/JPEG/GIF via juce::ImageFileFormat,
    // WebP via the vendored decoder. Non-base64 payloads are not images.
    const auto comma = source.indexOfChar (',');

    if (comma <= 0 || ! source.substring (0, comma).endsWith (";base64"))
        return {};

    juce::MemoryOutputStream decoded;

    if (! juce::Base64::convertFromBase64 (decoded, source.substring (comma + 1)))
        return {};

    auto image = juce::ImageFileFormat::loadFrom (decoded.getData(), decoded.getDataSize());

    if (! image.isValid())
        image = decodeWebPImage (decoded.getData(), decoded.getDataSize());

    return image;
}

void Painter::paintImage (juce::Graphics& g, const Node& node, const Style& style)
{
    const auto* sourceVar = node.props.getDynamicObject() != nullptr
                              ? node.props.getDynamicObject()->getProperties().getVarPointer ("src")
                              : nullptr;
    const auto source = sourceVar != nullptr ? sourceVar->toString() : juce::String();

    if (source.isEmpty())
        return;

    juce::Image image;

    // "img:N" — a handle from registerImage(): the decoded bitmap lives in
    // this instance's registry and the bridge only ever carried the handle.
    if (source.startsWith ("img:"))
    {
        if (node.res != nullptr)
            image = node.res->images.find (source);
        node.decodedSrcHash = source.hashCode64();
    }
    // Raw data URI or file path: memoised on the node, keyed by the string's
    // character-data address — O(1) per paint. Hashing a multi-megabyte URI
    // (the old lookup) per node per frame cost more than the decode it saved.
    else if (node.decodedImage.isValid()
             && node.decodedSrcAddress == source.getCharPointer().getAddress())
    {
        image = node.decodedImage;
    }
    else
    {
        // Miss (first paint, or the src genuinely changed): the shared
        // hash-keyed juce::ImageCache still dedupes the decode across nodes
        // showing the same asset — the hash is now computed once per prop
        // change instead of once per paint.
        const auto hash = (source.startsWith ("data:") ? source : "file:" + source).hashCode64();
        node.decodedSrcHash = hash;
        image = juce::ImageCache::getFromHashCode (hash);

        if (! image.isValid())
        {
            image = loadImageSource (source);

            if (image.isValid())
                juce::ImageCache::addImageToCache (image, hash);
        }

        node.decodedImage = image;
        node.decodedSrcAddress = source.getCharPointer().getAddress();
    }

    if (! image.isValid())
        return;

    // objectFit: "contain" (legacy default), "cover", "fill".
    const auto fit = style.getString ("objectFit");

    auto placement = juce::RectanglePlacement (juce::RectanglePlacement::centred);

    if (fit == "fill")
        placement = juce::RectanglePlacement (juce::RectanglePlacement::stretchToFit);
    else if (fit == "cover")
        placement = juce::RectanglePlacement (juce::RectanglePlacement::centred
                                              | juce::RectanglePlacement::fillDestination);

    juce::Graphics::ScopedSaveState save (g);

    if (fit == "cover")
        g.reduceClipRegion (node.frame.toNearestInt()); // cover overflows

    // tintColor: fill the image's alpha with a solid colour (icon tinting).
    if (const auto tint = style.getColour ("tintColor"))
    {
        const auto transform = placement.getTransformToFit (image.getBounds().toFloat(),
                                                            node.frame);
        g.reduceClipRegion (image, transform);
        g.setColour (*tint);
        g.fillRect (node.frame);
        return;
    }

    // Low-quality resampling turns bright single pixels into sparkle
    // when an asset is drawn below its native size.
    g.setImageResamplingQuality (juce::Graphics::highResamplingQuality);

    // A high-quality rescale is expensive, and reference-art UIs draw a
    // full-panel bitmap every frame — a ~1.6 Mpx plate downscaled per repaint
    // costs most of a core once anything animates. Cache the resampled bitmap
    // under (source, target size) and blit it 1:1 afterwards.
    //
    // Only for "fill": stretchToFit maps the whole image onto the whole frame,
    // so a frame-sized copy is an exact substitute. contain/cover letterbox or
    // crop, where a pre-scaled copy would change the geometry.
    if (fit == "fill" && node.res != nullptr)
    {
        const auto target = node.frame.getSmallestIntegerContainer();

        if (target.getWidth() > 0 && target.getHeight() > 0
            && (target.getWidth() != image.getWidth() || target.getHeight() != image.getHeight()))
        {
            // The instance's own cache (RenderResources), never a process
            // global or juce::ImageCache: the global would let one busy
            // editor thrash another's eviction, and juce::ImageCache evicts
            // on a timer and by total size, dropping a full-panel plate
            // between frames — measurably worse than no cache at all.
            auto& scaledCache = node.res->scaledImages;

            const RenderResources::ScaleKey key { node.decodedSrcHash, target.getWidth(), target.getHeight() };
            auto scaled = scaledCache.find (key);
            if (! scaled.isValid())
            {
                scaled = image.rescaled (target.getWidth(), target.getHeight(),
                                         juce::Graphics::highResamplingQuality);
                scaledCache.insert (key, scaled);
            }

            g.drawImageAt (scaled, target.getX(), target.getY());
            return;
        }
    }

    g.drawImage (image, node.frame, placement);
}

//==============================================================================
void Painter::paintCanvas (juce::Graphics& g, const Node& node)
{
    // The surface exists only once JS has asked for a buffer and committed it;
    // an un-drawn canvas paints nothing rather than a black rect.
    if (node.canvas == nullptr || ! node.canvas->image.isValid())
        return;

    g.setImageResamplingQuality (juce::Graphics::highResamplingQuality);
    g.drawImage (node.canvas->image, node.frame, juce::RectanglePlacement::stretchToFit);
}

} // namespace vsreact
