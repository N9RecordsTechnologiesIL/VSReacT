#include "Model.h"

#include <juce_core/juce_core.h>
#include <engine/framework/runtime/registry.h>
#include <engine/models/magenta_realtime_3/session.h>

#include <algorithm>
#include <filesystem>
#include <stdexcept>
#include <utility>

namespace mrt
{
#if defined(MRT3_CUDA_PORTABLE)
void requireCudaRuntime();
#endif

namespace
{
namespace rt = engine::runtime;
using LiveSession = engine::models::magenta_realtime_3::ILiveSession;

rt::TaskRequest makeRequest (const Controls& controls)
{
    constexpr std::array roles { "masked", "bass", "drums", "other", "bass+drums",
                                "bass+other", "drums+other", "bass+drums+other" };
    const auto role = std::clamp (controls.role, 0, static_cast<int> (roles.size()) - 1);
    rt::TaskRequest request;
    if (!controls.prompt.empty())
        request.text_input = rt::Transcript { controls.prompt, {} };
    request.options = {
        { "target_role", roles[static_cast<std::size_t> (role)] },
        { "guidance_scale", std::to_string (controls.styleGuidance) },
        { "audio_guidance_scale", std::to_string (controls.audioGuidance) },
        { "role_guidance_scale", std::to_string (controls.roleGuidance) },
        { "temperature", std::to_string (controls.temperature) },
        { "top_k", std::to_string (controls.topK) }
    };
    return request;
}

class GgufModel final : public Model
{
public:
    explicit GgufModel (const juce::File& file)
    {
#if defined(MRT3_CUDA_PORTABLE)
        requireCudaRuntime();
#endif
        rt::ModelLoadRequest load;
        load.model_path = std::filesystem::u8path (file.getFullPathName().toStdString());
        load.family_hint = "magenta_realtime_3";
        auto model = rt::make_default_registry().load (load);

        rt::SessionOptions options;
#if defined(MRT3_CUDA_PORTABLE)
        options.backend.type = engine::core::BackendType::Cuda;
#else
        options.backend.type = engine::core::BackendType::BestAvailable;
#endif
        options.backend.threads = std::clamp (juce::SystemStats::getNumCpus() / 2, 1, 8);
        session = model->create_task_session ({ rt::VoiceTaskKind::AudioGeneration, rt::RunMode::Streaming }, options);
        stream = dynamic_cast<LiveSession*> (session.get());
        if (stream == nullptr)
            throw std::runtime_error ("The GGUF package did not create an MRT3 live session.");

        rt::SessionPreparationRequest preparation;
        preparation.audio = rt::AudioPreparationContract { modelRate, 2, 0 };
        session->prepare (preparation);
        stream->set_retain_stream_output (false);
        chunk.samples.resize (2 * frameSamples);
    }

    void reset (const Controls& controls) override
    {
        stream->reset();
        stream->start_stream (makeRequest (controls));
        applied = controls;
        chunk.start_sample = 0;
    }

    bool process (const StereoFrame& input, StereoFrame& output, const Controls& controls) override
    {
        applyChanges (controls);
        for (std::size_t sample = 0; sample < input.left.size(); ++sample)
        {
            chunk.samples[2 * sample] = input.left[sample];
            chunk.samples[2 * sample + 1] = input.right[sample];
        }

        const auto event = stream->process_audio_chunk (chunk);
        chunk.start_sample += frameSamples;
        if (!event.audio_output)
            return false;

        const auto& audio = *event.audio_output;
        if (audio.sample_rate != modelRate || audio.channels != 2 || audio.samples.size() != chunk.samples.size())
            throw std::runtime_error ("MRT3 returned an unexpected audio frame format.");

        for (std::size_t sample = 0; sample < output.left.size(); ++sample)
        {
            output.left[sample] = audio.samples[2 * sample];
            output.right[sample] = audio.samples[2 * sample + 1];
        }
        return true;
    }

private:
    void applyChanges (const Controls& controls)
    {
        const bool newSampling = controls.temperature != applied.temperature || controls.topK != applied.topK;
        if (newSampling && !stream->set_live_sampling (controls.temperature, controls.topK))
        {
            reset (controls);
            return;
        }

        const bool newPrompt = controls.prompt != applied.prompt;
        const bool newConditioning = newPrompt || controls.role != applied.role
            || controls.styleGuidance != applied.styleGuidance || controls.audioGuidance != applied.audioGuidance
            || controls.roleGuidance != applied.roleGuidance;
        if (newConditioning)
            stream->set_live_conditioning (makeRequest (controls), newPrompt);
        if (newSampling || newConditioning)
            applied = controls;
    }

    std::unique_ptr<rt::IVoiceTaskSession> session;
    LiveSession* stream = nullptr;
    rt::AudioChunk chunk { modelRate, 2, 0, {} };
    Controls applied;
};
}

std::unique_ptr<Model> loadGgufModel (const juce::File& file)
{
    if (!file.existsAsFile())
        throw std::runtime_error ("Select a Magenta RealTime 3 GGUF model file.");
    return std::make_unique<GgufModel> (file);
}
}
