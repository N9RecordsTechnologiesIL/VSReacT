# The control showroom shares the gain/pan processor but has its own plugin ID.
cmake_minimum_required(VERSION 3.22)

project(VSReacTShowcaseExample VERSION 0.1.0)

include(FetchContent)
set(JUCE_SOURCE_DIR "" CACHE PATH "Optional path to a local JUCE checkout")

if (JUCE_SOURCE_DIR)
    add_subdirectory("${JUCE_SOURCE_DIR}" JUCE EXCLUDE_FROM_ALL)
else()
    FetchContent_Declare(JUCE
        GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
        # 8.0.14+, not 8.0.4: on Linux, 8.0.4's text shaper segfaults when a
        # custom font is missing a glyph for a non-ASCII character.
        GIT_TAG        8.0.14
        GIT_SHALLOW    TRUE)
    FetchContent_MakeAvailable(JUCE)
endif()

set(VSREACT_BUILD_TESTS OFF CACHE BOOL "" FORCE)
add_subdirectory("${CMAKE_CURRENT_SOURCE_DIR}/../.." vsreact-build)

juce_add_plugin(ShowcaseExample
    COMPANY_NAME "VSReacT"
    PRODUCT_NAME "VSReacT Showcase"
    BUNDLE_ID "com.vsreact.showcase"
    PLUGIN_MANUFACTURER_CODE Vsrt
    PLUGIN_CODE Vsw8
    FORMATS VST3 AU Standalone
    IS_SYNTH FALSE
    NEEDS_MIDI_INPUT FALSE
    NEEDS_MIDI_OUTPUT FALSE
    COPY_PLUGIN_AFTER_BUILD FALSE)

target_sources(ShowcaseExample PRIVATE ../gain/Source/GainPlugin.cpp)

# Build the UI with Bun before configuring this project.
juce_add_binary_data(ShowcaseAssets SOURCES ui/build/main.js)

target_compile_definitions(ShowcaseExample
    PRIVATE
        JUCE_WEB_BROWSER=0
        JUCE_USE_CURL=0
        JUCE_VST3_CAN_REPLACE_VST2=0
        VSREACT_SHOWCASE=1)

target_link_libraries(ShowcaseExample
    PRIVATE
        vsreact
        ShowcaseAssets
        juce::juce_audio_utils
    PUBLIC
        juce::juce_recommended_config_flags
        juce::juce_recommended_warning_flags)
