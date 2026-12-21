#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <delayimp.h>

#include <cstring>
#include <cwchar>
#include <iterator>
#include <stdexcept>

#define MRT3_WIDE_LITERAL_IMPL(value) L##value
#define MRT3_WIDE_LITERAL(value) MRT3_WIDE_LITERAL_IMPL(value)

extern "C" IMAGE_DOS_HEADER __ImageBase;

namespace
{
constexpr auto missingModule = VcppException (ERROR_SEVERITY_ERROR, ERROR_MOD_NOT_FOUND);
constexpr auto missingProcedure = VcppException (ERROR_SEVERITY_ERROR, ERROR_PROC_NOT_FOUND);

HMODULE loadPrivateCublas()
{
    constexpr wchar_t suffix[] = L"cuda\\" MRT3_WIDE_LITERAL (MRT3_CUBLAS_DLL);
    wchar_t path[32768];
    const auto count = GetModuleFileNameW (reinterpret_cast<HMODULE> (&__ImageBase),
                                          path, static_cast<DWORD> (std::size (path)));
    if (count == 0 || count >= std::size (path))
        return nullptr;

    auto* separator = std::wcsrchr (path, L'\\');
    if (separator == nullptr)
        return nullptr;

    const auto directoryLength = static_cast<size_t> (separator + 1 - path);
    if (directoryLength + std::size (suffix) > std::size (path))
        return nullptr;

    std::wmemcpy (separator + 1, suffix, std::size (suffix));
    return LoadLibraryExW (path, nullptr, LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32);
}

FARPROC WINAPI resolveCudaLibrary (unsigned notification, PDelayLoadInfo info)
{
    if (notification != dliNotePreLoadLibrary)
        return nullptr;

    HMODULE module;
    if (_stricmp (info->szDll, MRT3_CUBLAS_DLL) == 0)
        module = loadPrivateCublas();
    else if (_stricmp (info->szDll, "nvcuda.dll") == 0)
        module = LoadLibraryExW (L"nvcuda.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32);
    else
        return nullptr;

    // Keep the linker helper from retrying with the DAW's DLL search path.
    if (module == nullptr)
        RaiseException (missingModule, 0, 0, nullptr);

    return reinterpret_cast<FARPROC> (module);
}

bool preloadCudaImports (const char* library)
{
    __try
    {
        return SUCCEEDED (__HrLoadAllImportsForDll (library));
    }
    __except (GetExceptionCode() == missingModule || GetExceptionCode() == missingProcedure
                  ? EXCEPTION_EXECUTE_HANDLER : EXCEPTION_CONTINUE_SEARCH)
    {
        return false;
    }
}
}

extern "C" const PfnDliHook __pfnDliNotifyHook2 = resolveCudaLibrary;

namespace mrt
{
void requireCudaRuntime()
{
    static const bool available = []
    {
        if (!preloadCudaImports ("nvcuda.dll"))
            throw std::runtime_error ("The NVIDIA CUDA driver is missing or incompatible. Install a compatible NVIDIA driver.");

        if (!preloadCudaImports (MRT3_CUBLAS_DLL))
            throw std::runtime_error ("The CUDA cuBLAS runtime could not load. Keep the bundled cuda folder beside the plugin binary.");

        return true;
    }();
    (void) available;
}
}
