cmake_minimum_required(VERSION 3.24)
project(VSReacTMagentaRealtime3 VERSION 0.1.0)

include(FetchContent)
set(JUCE_SOURCE_DIR "" CACHE PATH "Optional path to a JUCE 8 checkout")
if(JUCE_SOURCE_DIR)
    add_subdirectory("${JUCE_SOURCE_DIR}" JUCE EXCLUDE_FROM_ALL)
else()
    FetchContent_Declare(juce
        GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
        GIT_TAG 8.0.14
        GIT_SHALLOW TRUE)
    FetchContent_MakeAvailable(juce)
endif()

set(VSREACT_BUILD_TESTS OFF CACHE BOOL "" FORCE)
add_subdirectory(../.. vsreact-build)

set(mlx_default OFF)
if(APPLE AND CMAKE_SYSTEM_PROCESSOR MATCHES "^(arm64|aarch64)$")
    set(mlx_default ON)
endif()
option(MRT3_MLX "Enable the official Apple Silicon MLX companion" ${mlx_default})
if(mlx_default)
    set(gguf_default OFF)
else()
    set(gguf_default ON)
endif()
option(MRT3_GGUF "Build the audio.cpp GGUF runtime" ${gguf_default})
option(MRT3_LIVE_STRETCH "Fit more live audio into each MRT3 frame with pitch-preserving time stretching" OFF)

juce_add_plugin(MagentaRealtime3
    COMPANY_NAME "VSReacT"
    PRODUCT_NAME "Magenta RealTime 3"
    BUNDLE_ID "com.vsreact.magentarealtime3"
    PLUGIN_MANUFACTURER_CODE Vsrt
    PLUGIN_CODE Mr03
    FORMATS VST3 Standalone
    VST3_CATEGORIES Fx Tools
    IS_SYNTH FALSE
    NEEDS_MIDI_INPUT FALSE
    NEEDS_MIDI_OUTPUT FALSE
    MICROPHONE_PERMISSION_ENABLED TRUE
    MICROPHONE_PERMISSION_TEXT "Magenta listens to your input to generate live accompaniment."
    COPY_PLUGIN_AFTER_BUILD FALSE)

set(ui_bundle "${CMAKE_CURRENT_SOURCE_DIR}/ui/build/main.js")
if(NOT EXISTS "${ui_bundle}")
    message(FATAL_ERROR "Build the VSReacT UI first: bun run --cwd vsreact/examples/magenta-realtime-3/ui build")
endif()
juce_add_binary_data(MagentaRealtime3Assets SOURCES "${ui_bundle}")
target_sources(MagentaRealtime3 PRIVATE Source/Plugin.cpp Source/LiveStream.cpp)
target_compile_definitions(MagentaRealtime3 PRIVATE
    JUCE_WEB_BROWSER=0
    JUCE_USE_CURL=0
    JUCE_VST3_CAN_REPLACE_VST2=0
    MRT3_MLX=$<BOOL:${MRT3_MLX}>
    MRT3_GGUF=$<BOOL:${MRT3_GGUF}>
    MRT3_LIVE_STRETCH=$<BOOL:${MRT3_LIVE_STRETCH}>)
target_link_libraries(MagentaRealtime3 PRIVATE
    vsreact
    MagentaRealtime3Assets
    juce::juce_audio_utils
    juce::juce_recommended_config_flags
    juce::juce_recommended_warning_flags)

if(MRT3_MLX)
    target_sources(MagentaRealtime3 PRIVATE Source/MlxModel.cpp)
endif()
if(MRT3_GGUF)
    include(cmake/AudioCpp.cmake)
    target_sources(MagentaRealtime3 PRIVATE Source/GgufModel.cpp)
    target_link_libraries(MagentaRealtime3 PRIVATE engine_runtime)
    if(MSVC AND WIN32 AND ENGINE_ENABLE_CUDA)
        include(cmake/CudaRuntime.cmake)
        mrt3_add_cuda_runtime(MagentaRealtime3)
    endif()
endif()

if(MRT3_LIVE_STRETCH)
    FetchContent_Declare(signalsmith-linear
        URL https://codeload.github.com/Signalsmith-Audio/linear/tar.gz/7bb1c8f36794d6980080ce817c91f8da8fe56a66
        URL_HASH SHA256=07dfbe843844f6f15b732e6f7e53c9fcfc9f224b2581e4fc572b7ef922037034
        DOWNLOAD_EXTRACT_TIMESTAMP FALSE)
    FetchContent_Declare(signalsmith-stretch
        URL https://codeload.github.com/Signalsmith-Audio/signalsmith-stretch/tar.gz/88061fd4eda56a2353c5d65c74aa3f4ccf76f9da
        URL_HASH SHA256=4dc468e46f208415ca66567cacfd8fb22b01d321fcdb4c2452278fee2426b09d
        DOWNLOAD_EXTRACT_TIMESTAMP FALSE)
    FetchContent_MakeAvailable(signalsmith-linear signalsmith-stretch)
    target_link_libraries(MagentaRealtime3 PRIVATE signalsmith-stretch)

    foreach(format IN ITEMS VST3 Standalone)
        set(wrapper MagentaRealtime3_${format})
        set(license_dir "$<TARGET_FILE_DIR:${wrapper}>/licenses")
        if(format STREQUAL "VST3" AND WIN32)
            set(license_dir "$<TARGET_FILE_DIR:${wrapper}>/../Resources/licenses")
        endif()
        add_custom_command(TARGET ${wrapper} POST_BUILD
            COMMAND "${CMAKE_COMMAND}" -E make_directory "${license_dir}"
            COMMAND "${CMAKE_COMMAND}" -E copy_if_different
                "${signalsmith-linear_SOURCE_DIR}/LICENSE.txt" "${license_dir}/Signalsmith-Linear.txt"
            COMMAND "${CMAKE_COMMAND}" -E copy_if_different
                "${signalsmith-stretch_SOURCE_DIR}/LICENSE.txt" "${license_dir}/Signalsmith-Stretch.txt"
            VERBATIM)
    endforeach()
endif()
