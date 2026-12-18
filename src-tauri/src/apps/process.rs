//! Which of the apps are running. One snapshot of the process list per
//! check; a process counts when its exe's file name matches and, where
//! Windows lets us read its exe, it's the same file as the installed one.
//!
//! "Same file" is by identity (volume and file index), not path text: one
//! file can have several paths (short 8.3 names, junctions, moved folders,
//! and app sandboxes that redirect AppData, which is how this was found).

use std::fs::OpenOptions;
use std::os::windows::fs::OpenOptionsExt;
use std::os::windows::io::AsRawHandle;
use std::path::Path;
use windows::Win32::Foundation::HANDLE;
use windows::Win32::Storage::FileSystem::{BY_HANDLE_FILE_INFORMATION, GetFileInformationByHandle};
use windows::Win32::Foundation::CloseHandle;
use windows::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW, TH32CS_SNAPPROCESS,
};
use windows::Win32::System::Threading::{
    OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION, QueryFullProcessImageNameW,
};
use windows::core::PWSTR;

pub struct Process {
    pid: u32,
    /// The exe's file name, lowercased.
    pub name: String,
}

pub fn snapshot() -> Vec<Process> {
    let mut out = Vec::new();
    unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return out;
        };
        let mut entry = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut ok = Process32FirstW(snap, &mut entry).is_ok();
        while ok {
            let len = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(entry.szExeFile.len());
            out.push(Process {
                pid: entry.th32ProcessID,
                name: String::from_utf16_lossy(&entry.szExeFile[..len]).to_lowercase(),
            });
            ok = Process32NextW(snap, &mut entry).is_ok();
        }
        let _ = CloseHandle(snap);
    }
    out
}

pub fn is_running(processes: &[Process], exe: &Path) -> bool {
    !pids_of(processes, exe).is_empty()
}

/// The ids of the processes running this exe.
pub fn pids_of(processes: &[Process], exe: &Path) -> Vec<u32> {
    let Some(want_name) = exe.file_name().map(|n| n.to_string_lossy().to_lowercase()) else {
        return Vec::new();
    };
    let want_path = exe.to_string_lossy().to_lowercase();
    let want_id = file_id(exe);
    processes
        .iter()
        .filter(|p| p.name == want_name)
        // Same name elsewhere on disk (a dev build, another copy) doesn't count.
        .filter(|p| match full_path(p.pid) {
            None => true,
            Some(path) => path == want_path || (want_id.is_some() && file_id(Path::new(&path)) == want_id),
        })
        .map(|p| p.pid)
        .collect()
}

/// A file's identity: its volume's serial number and its index on that volume.
fn file_id(path: &Path) -> Option<(u32, u32, u32)> {
    const FILE_READ_ATTRIBUTES: u32 = 0x80;
    const FILE_SHARE_ALL: u32 = 0x7;
    // Attributes only: works on an exe that's running.
    let file = OpenOptions::new().access_mode(FILE_READ_ATTRIBUTES).share_mode(FILE_SHARE_ALL).open(path).ok()?;
    let mut info = BY_HANDLE_FILE_INFORMATION::default();
    unsafe { GetFileInformationByHandle(HANDLE(file.as_raw_handle()), &mut info).ok()? };
    Some((info.dwVolumeSerialNumber, info.nFileIndexHigh, info.nFileIndexLow))
}

fn full_path(pid: u32) -> Option<String> {
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        let result = QueryFullProcessImageNameW(handle, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len);
        let _ = CloseHandle(handle);
        result.ok()?;
        Some(String::from_utf16_lossy(&buf[..len as usize]).to_lowercase())
    }
}

