# Statically linked cudart lets NVCC register its kernels during module load.
# cuBLAS and the NVIDIA driver are resolved on the model's worker thread.
function(mrt3_add_cuda_runtime target)
    find_package(CUDAToolkit REQUIRED)

    set(cublas_dll "cublas64_${CUDAToolkit_VERSION_MAJOR}.dll")
    set(cublas_lt_dll "cublasLt64_${CUDAToolkit_VERSION_MAJOR}.dll")
    find_file(cublas_runtime NAMES "${cublas_dll}"
        PATHS "${CUDAToolkit_BIN_DIR}" NO_DEFAULT_PATH NO_CACHE REQUIRED)
    find_file(cublas_lt_runtime NAMES "${cublas_lt_dll}"
        PATHS "${CUDAToolkit_BIN_DIR}" NO_DEFAULT_PATH NO_CACHE REQUIRED)

    target_sources(${target} PRIVATE "${CMAKE_CURRENT_FUNCTION_LIST_DIR}/../Source/CudaRuntime.cpp")
    target_compile_features(${target} PRIVATE cxx_std_17)
    target_compile_definitions(${target} PRIVATE
        MRT3_CUDA_PORTABLE=1
        "MRT3_CUBLAS_DLL=\"${cublas_dll}\"")
    target_link_libraries(${target} PRIVATE delayimp)
    target_link_options(${target} INTERFACE
        /NODEFAULTLIB:LIBCMT
        /DELAYLOAD:nvcuda.dll
        "/DELAYLOAD:${cublas_dll}")

    find_file(cuda_license NAMES LICENSE-libcublas.txt EULA.txt EULA.pdf
        PATHS "${CUDAToolkit_BIN_DIR}/.." NO_DEFAULT_PATH NO_CACHE)

    foreach(format IN ITEMS VST3 Standalone)
        set(wrapper ${target}_${format})
        if(NOT TARGET ${wrapper})
            continue()
        endif()

        set(runtime_dir "$<TARGET_FILE_DIR:${wrapper}>/cuda")
        add_custom_command(TARGET ${wrapper} POST_BUILD
            COMMAND "${CMAKE_COMMAND}" -E make_directory "${runtime_dir}"
            COMMAND "${CMAKE_COMMAND}" -E copy_if_different
                "${cublas_runtime}" "${cublas_lt_runtime}" "${runtime_dir}"
            VERBATIM)

        if(cuda_license)
            set(license_dir "$<TARGET_FILE_DIR:${wrapper}>/licenses")
            if(format STREQUAL "VST3")
                set(license_dir "$<TARGET_FILE_DIR:${wrapper}>/../Resources/licenses")
            endif()
            get_filename_component(license_extension "${cuda_license}" EXT)
            add_custom_command(TARGET ${wrapper} POST_BUILD
                COMMAND "${CMAKE_COMMAND}" -E make_directory "${license_dir}"
                COMMAND "${CMAKE_COMMAND}" -E copy_if_different "${cuda_license}"
                    "${license_dir}/NVIDIA-CUDA${license_extension}"
                VERBATIM)
        endif()
    endforeach()
endfunction()
