# Build only the model used by the plugin from a pinned audio.cpp snapshot.
find_package(Git REQUIRED)
FetchContent_Declare(mrt3_audiocpp
    URL https://codeload.github.com/0xShug0/audio.cpp/tar.gz/a9484955f961149625fbee51774b23cf0d18876b
    URL_HASH SHA256=6be949c7af32234a24ef5ac85047904d7b9a1b3b695cee2e64fe1f7ac92deb08
    DOWNLOAD_EXTRACT_TIMESTAMP FALSE
    # Otherwise Git discovers the enclosing checkout and silently skips every
    # patch path because it is outside the build subdirectory.
    PATCH_COMMAND "${CMAKE_COMMAND}" -E env "GIT_CEILING_DIRECTORIES=${FETCHCONTENT_BASE_DIR}"
                  "${GIT_EXECUTABLE}" apply "${CMAKE_CURRENT_LIST_DIR}/audio-cpp-live.patch"
                  "${CMAKE_CURRENT_LIST_DIR}/audio-cpp-pascal-graphs.patch"
    SOURCE_SUBDIR cmake/vsreact-no-autoconfigure)
FetchContent_MakeAvailable(mrt3_audiocpp)

# A local FETCHCONTENT_SOURCE_DIR override bypasses patching, so check it too.
file(STRINGS "${mrt3_audiocpp_SOURCE_DIR}/include/engine/models/magenta_realtime_3/session.h"
     mrt3_live_interface REGEX "class ILiveSession")
if(NOT mrt3_live_interface)
    message(FATAL_ERROR
        "audio.cpp is missing the MRT3 live session patch. Use a clean build directory "
        "or point FETCHCONTENT_SOURCE_DIR_MRT3_AUDIOCPP at a patched snapshot.")
endif()

function(mrt3_add_audiocpp)
    set(AUDIOCPP_MODEL_SET custom CACHE STRING "audio.cpp model selection for MRT3" FORCE)
    set(AUDIOCPP_MODELS magenta_realtime_3 CACHE STRING "audio.cpp model used by the MRT3 plugin" FORCE)
    set(ENGINE_ENABLE_NATIVE_CPU OFF CACHE BOOL "Optimize audio.cpp for this exact CPU")
    set(CMAKE_POSITION_INDEPENDENT_CODE ON)
    if(MSVC AND WIN32 AND ENGINE_ENABLE_CUDA)
        set(GGML_STATIC ON)
    endif()
    if(WIN32 AND ENGINE_ENABLE_VULKAN)
        # MSBuild file tracking can exceed MAX_PATH in ggml's nested shader-tool build.
        set_property(DIRECTORY PROPERTY EP_BASE "${CMAKE_CURRENT_BINARY_DIR}/ep")
    endif()
    add_subdirectory("${mrt3_audiocpp_SOURCE_DIR}" "${mrt3_audiocpp_BINARY_DIR}" EXCLUDE_FROM_ALL)
    if(MRT3_LIVE_STRETCH AND TARGET ggml-cuda)
        get_target_property(cuda_source_dir ggml-cuda SOURCE_DIR)
        set_property(SOURCE "${cuda_source_dir}/ggml-cuda.cu" TARGET_DIRECTORY ggml-cuda APPEND
            PROPERTY COMPILE_DEFINITIONS GGML_CUDA_GRAPHS_PRE_AMPERE_DEFAULT=1)
    endif()
endfunction()

mrt3_add_audiocpp()
