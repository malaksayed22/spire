import { useEffect, useRef, useState } from 'react';

export type PickedFile = { name: string; sizeBytes: number };

export const canPickFiles = true;

const toPickedFiles = (files: FileList | null): readonly PickedFile[] =>
  Array.from(files ?? [], (file) => ({ name: file.name, sizeBytes: file.size }));

export const pickFiles = (): Promise<readonly PickedFile[]> =>
  new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.addEventListener('change', () => resolve(toPickedFiles(input.files)));
    input.addEventListener('cancel', () => resolve([]));
    input.click();
  });

const carriesFiles = (event: DragEvent): boolean => event.dataTransfer?.types.includes('Files') ?? false;

/**
 * Makes the whole page a drop zone for files dragged in from the desktop: `isDragging` is true while one is over
 * the window (so the command bar can show its drop zone), and a drop anywhere attaches the files. Without this a
 * file dropped beside the bar would make the browser navigate away to it.
 */
export const useFileDrop = (onFiles: (files: readonly PickedFile[]) => void): { isDragging: boolean } => {
  const [isDragging, setIsDragging] = useState(false);
  const onFilesRef = useRef(onFiles);
  useEffect(() => {
    onFilesRef.current = onFiles;
  });

  useEffect(() => {
    const handleDragOver = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      setIsDragging(true);
    };
    // Moving between elements fires dragleave with a relatedTarget; leaving the window has none.
    const handleDragLeave = (event: DragEvent) => {
      if (event.relatedTarget === null) setIsDragging(false);
    };
    const handleDrop = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      setIsDragging(false);
      onFilesRef.current(toPickedFiles(event.dataTransfer?.files ?? null));
    };

    document.addEventListener('dragover', handleDragOver);
    document.addEventListener('dragleave', handleDragLeave);
    document.addEventListener('drop', handleDrop);
    return () => {
      document.removeEventListener('dragover', handleDragOver);
      document.removeEventListener('dragleave', handleDragLeave);
      document.removeEventListener('drop', handleDrop);
    };
  }, []);

  return { isDragging };
};
