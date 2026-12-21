#pragma once

#include "FontRegistry.h"
#include "ImageRegistry.h"
#include "Style.h"

#include <map>
#include <optional>
#include <tuple>
#include <vector>

namespace vsreact
{

/** Resize and animation can create dozens of large bitmaps in a few seconds.
    Bound both pixel memory and entry count. Touches are O(log n), only a
    miss at capacity needs to scan this small cache for the coldest entry. */
template <typename Key>
class BitmapCache
{
public:
    BitmapCache (size_t maxEntries, size_t maxBytes)
        : entryLimit (maxEntries), byteLimit (maxBytes) {}

    juce::Image find (const Key& key)
    {
        const auto found = entries.find (key);
        if (found == entries.end())
            return {};

        found->second.lastUse = ++sequence;
        return found->second.image;
    }

    void insert (const Key& key, const juce::Image& image)
    {
        if (! image.isValid())
            return;
        const auto cost = estimate (image);
        if (cost > byteLimit || entryLimit == 0 || entries.count (key) != 0)
            return;

        while (entries.size() >= entryLimit || bytes + cost > byteLimit)
        {
            auto oldest = entries.begin();
            for (auto it = entries.begin(); it != entries.end(); ++it)
                if (it->second.lastUse < oldest->second.lastUse)
                    oldest = it;

            bytes -= estimate (oldest->second.image);
            entries.erase (oldest);
        }

        entries.emplace (key, Entry { image, ++sequence });
        bytes += cost;
    }

    size_t size() const noexcept { return entries.size(); }
    size_t sizeBytes() const noexcept { return bytes; }

private:
    struct Entry { juce::Image image; juce::uint64 lastUse; };
    static size_t estimate (const juce::Image& image) noexcept
    {
        return (size_t) image.getWidth() * (size_t) image.getHeight() * 4;
    }

    size_t entryLimit, byteLimit, bytes = 0;
    juce::uint64 sequence = 0;
    std::map<Key, Entry> entries;
};

/** Per-instance rendering state: the registries fed from JS (registerFont /
    registerImage) and the paint-time caches. Owned by the ShadowTree, so
    every RootView — i.e. every plugin editor — gets its own. Two instances
    of a plugin in one process must never resolve through each other's
    registries or thrash each other's cache eviction, and a DAW loading two
    instances is the normal case, not the edge case. Message thread only. */
struct RenderResources
{
    FontRegistry fonts;
    ImageRegistry images;

    /** paintText: untransformed glyph outlines (baseline at y=0) keyed by
        typeface/size/text — extraction from an OTF is the expensive part. */
    struct Outline
    {
        juce::Path path;
        juce::Rectangle<float> box;
    };

    std::map<juce::String, Outline> glyphOutlines;

    /** Use the source hash or registry handle, not a raw pixel address
        that can be recycled after an image is unmounted. */
    using ScaleKey = std::tuple<juce::int64, int, int>;
    BitmapCache<ScaleKey> scaledImages { 64, 16 * 1024 * 1024 };
    BitmapCache<juce::String> conics { 24, 4 * 1024 * 1024 };

    /** Box shadows: the rendered (Gaussian-blurred) bitmap keyed by kind,
        colour, radius, offset and origin-relative path geometry. A lit meter
        wall re-ran a full DropShadow per segment per frame; identical
        geometry now blurs once and blits after. */
    BitmapCache<juce::String> shadows { 256, 4 * 1024 * 1024 };

    /** Parsed gradients keyed on the stops array's identity (plus type and
        angle) — prop patches keep untouched vars alive, so the pointer only
        changes when the gradient actually did. */
    // Retain the array for as long as its address is a key. Otherwise
    // allocator reuse after a patch can paint a previous theme's colours.
    struct ParsedGradient { juce::var source; Style::Gradient value; };
    std::map<juce::String, ParsedGradient> gradients;

    /** backgroundLayers: each layer parsed (gradient or flat colour) once,
        keyed on the layers array's identity. */
    struct BackgroundLayer
    {
        std::optional<Style::Gradient> gradient;
        std::optional<juce::Colour> colour;
    };

    struct ParsedLayers { juce::var source; std::vector<BackgroundLayer> values; };
    std::map<const void*, ParsedLayers> backgroundLayers;
};

} // namespace vsreact
