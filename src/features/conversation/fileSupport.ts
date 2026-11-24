export type PickedFile = { name: string; sizeBytes: number };

/** Native build: attaching files is a desktop-browser capability for now. See fileSupport.web.ts. */
export const canPickFiles = false;

export const pickFiles = async (): Promise<readonly PickedFile[]> => [];

/** Native has no drag-and-drop of files from outside the app. */
export const useFileDrop = (_onFiles: (files: readonly PickedFile[]) => void): { isDragging: boolean } => ({
  isDragging: false,
});
