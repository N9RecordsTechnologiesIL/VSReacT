#include "Model.h"

#include <juce_core/juce_core.h>
#include <chrono>
#include <cstdint>
#include <cstring>
#include <filesystem>
#include <limits>
#include <stdexcept>
#include <utility>
#include <vector>

namespace mrt
{
namespace
{
constexpr int defaultPort = 47853;
constexpr int timeoutMs = 3000;
constexpr size_t maxPromptBytes = 4096;
constexpr size_t frameBytes = frameSamples * 2 * sizeof (float);
// Protocol v1 is shared with runtime/mrt3_sidecar/__init__.py.
constexpr std::array<uint8_t, 8> magic { 'V', 'S', 'M', 'R', 'T', '3', 1, 0 };

static_assert (std::numeric_limits<float>::is_iec559 && sizeof (float) == 4);

int runtimePort()
{
    const auto configured = juce::SystemStats::getEnvironmentVariable ("VSREACT_MRT3_PORT", {});
    if (configured.isEmpty())
        return defaultPort;

    if (configured.length() <= 5 && configured.containsOnly ("0123456789"))
    {
        const auto port = configured.getIntValue();
        if (port >= 1 && port <= 65535)
            return port;
    }
    throw std::runtime_error ("VSREACT_MRT3_PORT must be between 1 and 65535.");
}

bool isSameModel (const juce::String& companionPath, const juce::File& selectedFile)
{
    if (! juce::File::isAbsolutePath (companionPath))
        return false;

    const juce::File companionFile (companionPath);
    if (companionFile == selectedFile)
        return true;

    std::error_code error;
    return std::filesystem::equivalent (
        std::filesystem::u8path (companionPath.toStdString()),
        std::filesystem::u8path (selectedFile.getFullPathName().toStdString()), error);
}

class MlxModel final : public Model
{
public:
    explicit MlxModel (const juce::File& file)
    {
        const auto port = runtimePort();
        if (! socket.connect ("127.0.0.1", port, timeoutMs))
            throw std::runtime_error ("Start the MRT3 companion on port " + std::to_string (port) + " and try again.");

        write (magic.data(), static_cast<int> (magic.size()));
        const auto [code, length] = readResponse();
        if (code != 'H' || length == 0 || length > 4096)
            throw std::runtime_error ("Unexpected MRT3 companion handshake.");

        const auto modelPath = readText (length);
        if (! isSameModel (modelPath, file))
            throw std::runtime_error ("The companion loaded " + modelPath.toStdString()
                                      + ". Select that model file or restart the companion with the correct MAGENTA_HOME.");

        frameRequest.reserve (1 + 7 * sizeof (uint32_t) + maxPromptBytes + frameBytes);
    }

    void reset (const Controls&) override
    {
        const uint8_t resetCommand = 0;
        write (&resetCommand, 1);

        const auto [code, length] = readResponse();
        if (code != 'R' || length != 0)
            throw std::runtime_error ("Unexpected MRT3 companion reset response.");
    }

    bool process (const StereoFrame& input, StereoFrame& output, const Controls& controls) override
    {
        if (controls.prompt.size() > maxPromptBytes)
            throw std::runtime_error ("Style prompt exceeds 4096 UTF-8 bytes.");

        frameRequest.clear();
        frameRequest.push_back (1);
        append (static_cast<uint32_t> (controls.role));
        appendFloat (controls.styleGuidance);
        appendFloat (controls.audioGuidance);
        appendFloat (controls.roleGuidance);
        appendFloat (controls.temperature);
        append (static_cast<uint32_t> (controls.topK));
        append (static_cast<uint32_t> (controls.prompt.size()));
        frameRequest.insert (frameRequest.end(), controls.prompt.begin(), controls.prompt.end());

        for (size_t sample = 0; sample < input.left.size(); ++sample)
        {
            appendFloat (input.left[sample]);
            appendFloat (input.right[sample]);
        }

        write (frameRequest.data(), static_cast<int> (frameRequest.size()));
        const auto [code, length] = readResponse();
        if (code == 'P' && length == 0)
            return false;
        if (code != 'A' || length != frameBytes)
            throw std::runtime_error ("The MRT3 companion returned an invalid audio frame.");

        read (interleaved.data(), static_cast<int> (frameBytes));
        for (size_t sample = 0; sample < output.left.size(); ++sample)
        {
            output.left[sample] = frameSample (2 * sample);
            output.right[sample] = frameSample (2 * sample + 1);
        }
        return true;
    }

private:
    using Clock = std::chrono::steady_clock;

    void append (uint32_t value)
    {
        for (int shift = 0; shift < 32; shift += 8)
            frameRequest.push_back (static_cast<uint8_t> (value >> shift));
    }

    void appendFloat (float value)
    {
        uint32_t bits;
        std::memcpy (&bits, &value, sizeof (bits));
        append (bits);
    }

    float frameSample (size_t index) const
    {
        auto bits = juce::ByteOrder::littleEndianInt (interleaved.data() + index * sizeof (float));
        float value;
        std::memcpy (&value, &bits, sizeof (value));
        return value;
    }

    void write (const void* source, int bytes)
    {
        const auto* data = static_cast<const uint8_t*> (source);
        const auto deadline = Clock::now() + std::chrono::milliseconds (timeoutMs);

        while (bytes > 0)
        {
            wait (false, deadline);
            const int sent = socket.write (data, bytes);
            if (sent <= 0)
                throw std::runtime_error ("The MRT3 companion disconnected.");
            data += sent;
            bytes -= sent;
        }
    }

    void read (void* destination, int bytes)
    {
        auto* data = static_cast<uint8_t*> (destination);
        const auto deadline = Clock::now() + std::chrono::milliseconds (timeoutMs);

        while (bytes > 0)
        {
            wait (true, deadline);
            const int received = socket.read (data, bytes, false);
            if (received <= 0)
                throw std::runtime_error ("The MRT3 companion disconnected.");
            data += received;
            bytes -= received;
        }
    }

    void wait (bool reading, Clock::time_point deadline)
    {
        const auto remaining = std::chrono::ceil<std::chrono::milliseconds> (deadline - Clock::now());
        if (remaining.count() <= 0)
            throw std::runtime_error ("The MRT3 companion timed out.");

        const auto result = socket.waitUntilReady (reading, static_cast<int> (remaining.count()));
        if (result == 0)
            throw std::runtime_error ("The MRT3 companion timed out.");
        if (result < 0)
            throw std::runtime_error ("The MRT3 companion disconnected.");
    }

    std::pair<uint8_t, uint32_t> readResponse()
    {
        std::array<uint8_t, 5> header {};
        read (header.data(), static_cast<int> (header.size()));
        const auto length = juce::ByteOrder::littleEndianInt (header.data() + 1);

        if (header.front() == 'E' && length <= 4096)
            throw std::runtime_error ("MRT3 companion: " + readText (length).toStdString());

        return { header.front(), length };
    }

    juce::String readText (uint32_t length)
    {
        std::string message (length, '\0');
        read (message.data(), static_cast<int> (length));
        return juce::String::fromUTF8 (message.data(), static_cast<int> (length));
    }

    juce::StreamingSocket socket;
    std::vector<uint8_t> frameRequest;
    std::array<uint8_t, frameBytes> interleaved {};
};
}

std::unique_ptr<Model> loadMlxModel (const juce::File& file)
{
    return std::make_unique<MlxModel> (file);
}
}
