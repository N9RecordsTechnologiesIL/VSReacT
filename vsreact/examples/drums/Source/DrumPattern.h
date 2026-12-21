#pragma once

#include <juce_core/juce_core.h>
#include <atomic>

// The processor owns the pads. Editor recreation and bundle reloads must
// read the current groove without writing defaults over it.
class DrumPattern
{
public:
    static constexpr int rows = 3, steps = 16;

    DrumPattern()
    {
        for (int s = 0; s < steps; ++s)
        {
            pads[0][s] = (s % 4 == 0);
            pads[1][s] = (s % 8 == 4);
            pads[2][s] = (s % 2 == 0);
        }
    }

    bool at (int row, int step) const noexcept { return pads[row][step].load(); }

    void set (int row, int step, bool on)
    {
        if (row < 0 || row >= rows || step < 0 || step >= steps)
            return;

        pads[row][step].store (on);
        hasPattern.store (true);
    }

    bool setRows (const juce::var& value)
    {
        const auto* grid = value.getArray();
        if (grid == nullptr || grid->size() != rows)
            return false;

        for (const auto& row : *grid)
            if (! row.isArray() || row.size() != steps)
                return false;

        for (int r = 0; r < rows; ++r)
            for (int s = 0; s < steps; ++s)
                pads[r][s].store (bool (grid->getReference (r)[s]));
        hasPattern.store (true);
        return true;
    }

    // A new instance takes the original UI's default on first open.
    // An explicitly cleared (all-false) pattern is still a saved pattern.
    juce::var snapshot() const
    {
        if (! hasPattern.load())
            return {};

        juce::Array<juce::var> grid;
        for (const auto& row : pads)
        {
            juce::Array<juce::var> values;
            for (const auto& pad : row)
                values.add (pad.load());
            grid.add (juce::var (values));
        }
        return juce::var (grid);
    }

    void saveTo (juce::XmlElement& state) const
    {
        if (! hasPattern.load())
            return;

        juce::String bits;
        for (const auto& row : pads)
            for (const auto& pad : row)
                bits << (pad.load() ? '1' : '0');
        state.setAttribute ("drumPattern", bits);
    }

    bool restoreFrom (const juce::XmlElement& state)
    {
        const auto bits = state.getStringAttribute ("drumPattern");
        if (bits.length() != rows * steps || ! bits.containsOnly ("01"))
            return false;

        for (int r = 0; r < rows; ++r)
            for (int s = 0; s < steps; ++s)
                pads[r][s].store (bits[r * steps + s] == '1');
        hasPattern.store (true);
        return true;
    }

private:
    std::atomic<bool> pads[rows][steps];
    std::atomic<bool> hasPattern { false };
};
