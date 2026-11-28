import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { SUPPORTED_IMAGE_MIME_TYPES } from '@/api-types';
import { apiClient } from '@/lib/api-client';

export interface TextFileAttachment {
	id: string;
	name: string;
	path: string;
	content: string;
	size: number;
	kind: 'code' | 'audio-transcript';
}

const SKIP_DIRS = ['node_modules/', '.git/', 'dist/', '.next/', '.wrangler/', 'build/', '.cache/'];
const SKIP_FILES = new Set([
	'bun.lock',
	'bun.lockb',
	'package-lock.json',
	'yarn.lock',
	'pnpm-lock.yaml',
	'.DS_Store',
	'Thumbs.db',
]);
const MAX_FILES = 200;
const MAX_FILE_BYTES = 250_000;
const MAX_TOTAL_CHARS = 400_000;

const TEXT_EXTENSIONS = new Set([
	'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'json', 'html', 'htm', 'css', 'scss',
	'md', 'mdx', 'txt', 'sql', 'csv', 'yaml', 'yml', 'toml', 'xml', 'svg',
	'py', 'go', 'rs', 'java', 'rb', 'php', 'sh', 'env', 'example', 'gitignore',
]);

const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'm4a', 'webm', 'ogg', 'flac', 'aac']);

function isImageFile(file: File): boolean {
	return (SUPPORTED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)
		|| /\.(png|jpe?g|webp|gif)$/i.test(file.name);
}

function isAudioFile(file: File): boolean {
	const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
	return file.type.startsWith('audio/') || AUDIO_EXTENSIONS.has(ext);
}

function isTextFile(file: File): boolean {
	if (file.type.startsWith('text/') || file.type === 'application/json') return true;
	const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
	return TEXT_EXTENSIONS.has(ext);
}

export function formatAttachedFilesForPrompt(files: TextFileAttachment[]): string {
	if (files.length === 0) return '';
	const blocks = files.map((f) => {
		const label = f.kind === 'audio-transcript'
			? `Audio Transcript (${f.path})`
			: f.path;
		return `--- File: ${label} ---\n${f.content}`;
	});
	return `\n\n[Attached Context Files]\n${blocks.join('\n\n')}`;
}

export function useFileAttachments(onImagesDetected?: (files: File[]) => void) {
	const [attachedFiles, setAttachedFiles] = useState<TextFileAttachment[]>([]);
	const [isReadingFiles, setIsReadingFiles] = useState(false);

	const addFiles = useCallback(async (rawFiles: File[]) => {
		if (rawFiles.length === 0) return;

		const images: File[] = [];
		const others: File[] = [];

		for (const f of rawFiles) {
			const relPath = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
			if (SKIP_DIRS.some((dir) => relPath.includes(dir))) continue;
			if (SKIP_FILES.has(f.name) || /\.map$|\.min\.(js|css)$/i.test(f.name)) continue;
			if (isImageFile(f)) {
				images.push(f);
			} else {
				others.push(f);
			}
		}

		if (images.length > 0 && onImagesDetected) {
			onImagesDetected(images);
		}
		if (others.length === 0) return;

		setIsReadingFiles(true);
		try {
			const nextItems: TextFileAttachment[] = [];
			let totalChars = attachedFiles.reduce((sum, f) => sum + f.content.length, 0);

			for (const file of others.slice(0, MAX_FILES)) {
				const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
				if (isAudioFile(file)) {
					try {
						const transcript = await apiClient.transcribeAudio(file, file.name);
						if (transcript) {
							nextItems.push({
								id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
								name: file.name,
								path: relPath,
								content: transcript,
								size: file.size,
								kind: 'audio-transcript',
							});
						}
					} catch (err) {
						toast.error(`Failed to transcribe ${file.name}: ${err instanceof Error ? err.message : 'error'}`);
					}
					continue;
				}

				if (!isTextFile(file) && file.size > MAX_FILE_BYTES) {
					continue;
				}

				const text = await file.slice(0, MAX_FILE_BYTES).text();
				if (totalChars + text.length > MAX_TOTAL_CHARS) {
					toast.info(`Attached ${nextItems.length} files (context limit reached for remaining files).`);
					break;
				}
				totalChars += text.length;
				nextItems.push({
					id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
					name: file.name,
					path: relPath,
					content: text,
					size: file.size,
					kind: 'code',
				});
			}

			if (nextItems.length > 0) {
				setAttachedFiles((prev) => [...prev, ...nextItems].slice(0, MAX_FILES));
			}
		} finally {
			setIsReadingFiles(false);
		}
	}, [attachedFiles, onImagesDetected]);

	const removeAttachedFile = useCallback((id: string) => {
		setAttachedFiles((prev) => prev.filter((f) => f.id !== id));
	}, []);

	const clearAttachedFiles = useCallback(() => {
		setAttachedFiles([]);
	}, []);

	return {
		attachedFiles,
		isReadingFiles,
		addFiles,
		removeAttachedFile,
		clearAttachedFiles,
	};
}
