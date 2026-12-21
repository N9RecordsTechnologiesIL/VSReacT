#pragma once

#include <array>
#include <memory>
#include <string>

namespace juce { class File; }

namespace mrt
{
inline constexpr int modelRate = 48000;
inline constexpr int frameSamples = 1920;

struct Controls
{
    std::string prompt;
    int role = 0;
    float styleGuidance = 1.4f;
    float audioGuidance = 0.6f;
    float roleGuidance = 3.6f;
    float temperature = 1.0f;
    int topK = 30;
};

struct StereoFrame
{
    std::array<float, frameSamples> left {};
    std::array<float, frameSamples> right {};
};

class Model
{
public:
    virtual ~Model() = default;
    virtual void reset (const Controls&) = 0;
    virtual bool process (const StereoFrame& input, StereoFrame& output, const Controls&) = 0;
};

std::unique_ptr<Model> loadMlxModel (const juce::File&);
std::unique_ptr<Model> loadGgufModel (const juce::File&);
}
