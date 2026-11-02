// Chromium's File System Access methods that TypeScript's DOM types lack. Only read access is
// declared, so asking for write access doesn't even compile.

interface FileSystemReadPermission {
  mode: "read";
}

interface FileSystemHandle {
  queryPermission(descriptor: FileSystemReadPermission): Promise<PermissionState>;
  requestPermission(descriptor: FileSystemReadPermission): Promise<PermissionState>;
}

interface Window {
  showDirectoryPicker?(options: { id?: string; mode: "read" }): Promise<FileSystemDirectoryHandle>;
}
