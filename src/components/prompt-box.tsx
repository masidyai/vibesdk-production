import { type FormEvent, type ReactNode, type RefObject, useRef } from 'react';
import { ArrowRightIcon } from '@phosphor-icons/react';
import { FileText, FolderOpen, Loader2, Mic, Paperclip, Square, X } from 'lucide-react';
import { cn } from '@cloudflare/kumo';
import { ImageAttachmentPreview } from '@/components/image-attachment-preview';
import { ImageUploadButton } from '@/components/image-upload-button';
import { CreditsBanner } from '@/components/credits-banner';
import { OrangeButton } from '@/components/shared/OrangeButton';
import { ModelTierSelector } from '@/components/model-tier-selector';
import { useTypewriterPlaceholder } from '@/hooks/use-typewriter-placeholder';
import { useVoiceInput } from '@/hooks/use-voice-input';
import type { TextFileAttachment } from '@/hooks/use-file-attachments';
import type { ImageAttachment } from '@/api-types';
import { type UsageSummary } from '@/hooks/use-limits';
import type { ModelTier } from 'shared/constants/model-tiers';

const MAX_WORDS = 8000;
const countWords = (text: string): number => {
	return text
		.trim()
		.split(/\s+/)
		.filter((word) => word.length > 0).length;
};

interface DragHandlers {
	onDragEnter: (e: React.DragEvent) => void;
	onDragLeave: (e: React.DragEvent) => void;
	onDragOver: (e: React.DragEvent) => void;
	onDrop: (e: React.DragEvent) => void;
}

export interface PromptBoxProps {
	value: string;
	onChange: (value: string) => void;
	onSubmit: () => void;

	placeholder?: string;
	animatedPlaceholder?: boolean;
	placeholderPhrases?: string[];

	images: ImageAttachment[];
	onAddImages: (files: File[]) => void;
	onRemoveImage: (id: string) => void;
	isProcessing?: boolean;
	compactImagePreview?: boolean;

	attachedFiles?: TextFileAttachment[];
	onAddFiles?: (files: File[]) => void;
	onRemoveFile?: (id: string) => void;

	modelTier?: ModelTier;
	onModelTierChange?: (tier: ModelTier) => void;

	isDragging: boolean;
	dragHandlers: DragHandlers;

	disabled?: boolean;
	submitDisabled?: boolean;

	limitsData?: UsageSummary | null;
	onConnectCloudflare?: () => void;

	variant?: 'compact' | 'expanded';

	leftActions?: ReactNode;
	rightActions?: ReactNode;
	submitIcon?: ReactNode;
	aboveContent?: ReactNode;

	maxWords?: number;
	formRef?: RefObject<HTMLFormElement | null>;
	className?: string;
}

function FileChips({
	files,
	onRemove,
}: {
	files: TextFileAttachment[];
	onRemove?: (id: string) => void;
}) {
	if (files.length === 0) return null;
	return (
		<div className="flex flex-wrap gap-1.5 px-1">
			{files.map((file) => (
				<span
					key={file.id}
					className="inline-flex items-center gap-1.5 rounded-md border border-border-primary bg-bg-2/80 px-2 py-0.5 text-[11px] text-text-secondary max-w-[200px]"
					title={file.path}
				>
					<FileText className="size-3 shrink-0 text-brand" />
					<span className="truncate">{file.path}</span>
					{onRemove && (
						<button
							type="button"
							onClick={() => onRemove(file.id)}
							className="text-text-tertiary hover:text-text-primary"
							aria-label={`Remove ${file.name}`}
						>
							<X className="size-3" />
						</button>
					)}
				</span>
			))}
		</div>
	);
}

export function PromptBox({
	value,
	onChange,
	onSubmit,
	placeholder = '',
	animatedPlaceholder = false,
	placeholderPhrases = [],
	images,
	onAddImages,
	onRemoveImage,
	isProcessing = false,
	compactImagePreview = false,
	attachedFiles = [],
	onAddFiles,
	onRemoveFile,
	modelTier,
	onModelTierChange,
	isDragging,
	dragHandlers,
	disabled = false,
	submitDisabled = false,
	limitsData,
	onConnectCloudflare,
	variant = 'compact',
	leftActions,
	rightActions,
	submitIcon,
	aboveContent,
	maxWords,
	formRef,
	className,
}: PromptBoxProps) {
	const internalTextareaRef = useRef<HTMLTextAreaElement>(null);
	const fileInputRef = useRef<HTMLInputElement>(null);
	const folderInputRef = useRef<HTMLInputElement>(null);
	const typewriterText = useTypewriterPlaceholder(
		placeholderPhrases,
		animatedPlaceholder,
	);

	const { isRecording, isTranscribing, toggleRecording } = useVoiceInput(
		value,
		onChange,
	);

	const resolvedPlaceholder = animatedPlaceholder
		? `${placeholder}${typewriterText}`
		: placeholder;

	const wordLimit = maxWords ?? MAX_WORDS;

	const handleTextChange = (newValue: string) => {
		if (maxWords !== undefined) {
			const newWordCount = countWords(newValue);
			if (newWordCount > wordLimit) return;
		}
		onChange(newValue);
	};

	const canSubmit = Boolean(value.trim() || images.length > 0 || attachedFiles.length > 0);

	const handleSubmit = (e: FormEvent) => {
		e.preventDefault();
		if (!canSubmit) return;
		onSubmit();
	};

	const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			if (canSubmit) onSubmit();
		}
	};

	const handlePaste = (e: React.ClipboardEvent) => {
		const clipboardData = e.clipboardData;
		if (!clipboardData) return;

		const items = clipboardData.items;
		const pastedFiles: File[] = [];

		if (items) {
			for (let i = 0; i < items.length; i++) {
				const item = items[i];
				if (item.kind === 'file') {
					const file = item.getAsFile();
					if (file) {
						const fileName =
							file.name && file.name !== 'blob'
								? file.name
								: `screenshot-${Date.now()}.png`;
						pastedFiles.push(
							new File([file], fileName, {
								type: file.type || 'image/png',
								lastModified: Date.now(),
							}),
						);
					}
				}
			}
		} else if (clipboardData.files && clipboardData.files.length > 0) {
			pastedFiles.push(...Array.from(clipboardData.files));
		}

		if (pastedFiles.length > 0) {
			const hasImagesOrAttachments = pastedFiles.some(
				(f) =>
					f.type.startsWith('image/') ||
					f.type.startsWith('audio/') ||
					/\.(png|jpe?g|webp|gif|svg)$/i.test(f.name) ||
					f.size > 0,
			);

			if (hasImagesOrAttachments) {
				e.preventDefault();
				if (onAddFiles) {
					onAddFiles(pastedFiles);
				} else {
					const imageFiles = pastedFiles.filter(
						(f) =>
							f.type.startsWith('image/') ||
							/\.(png|jpe?g|webp|gif|svg)$/i.test(f.name),
					);
					if (imageFiles.length > 0) {
						onAddImages(imageFiles);
					}
				}
			}
		}
	};

	const isCompact = variant === 'compact';
	const maxHeight = isCompact ? 120 : 300;
	const borderRadius = isCompact ? 12 : 18;

	const autoResize = (el: HTMLTextAreaElement) => {
		el.style.height = '0px';
		el.style.height =
			Math.min(Math.max(el.scrollHeight, isCompact ? 40 : 0), maxHeight) +
			'px';
	};

	const dragOverlay = isDragging && (
		<div className="absolute inset-0 flex items-center justify-center bg-brand/10 backdrop-blur-sm rounded-xl z-50 pointer-events-none">
			<p className="text-kumo-brand font-medium">Drop images, files, or folders here</p>
		</div>
	);

	const hiddenFileInputs = (
		<>
			<input
				ref={fileInputRef}
				type="file"
				multiple
				className="hidden"
				accept="image/*,audio/*,.ts,.tsx,.js,.jsx,.json,.html,.css,.md,.txt,.sql,.csv,.yaml,.yml,.toml,.py,.go,.rs,.svg"
				onChange={(e) => {
					const selected = Array.from(e.target.files ?? []);
					if (selected.length > 0) {
						if (onAddFiles) onAddFiles(selected);
						else onAddImages(selected);
					}
					e.target.value = '';
				}}
				disabled={disabled || isProcessing}
			/>
			<input
				ref={folderInputRef}
				type="file"
				multiple
				className="hidden"
				{...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
				onChange={(e) => {
					const selected = Array.from(e.target.files ?? []);
					if (selected.length > 0 && onAddFiles) {
						onAddFiles(selected);
					}
					e.target.value = '';
				}}
				disabled={disabled || isProcessing}
			/>
		</>
	);

	const mediaButtons = (
		<div className="flex items-center gap-1">
			{onAddFiles ? (
				<>
					<button
						type="button"
						onClick={() => fileInputRef.current?.click()}
						disabled={disabled || isProcessing}
						title="Attach images, files, or audio"
						aria-label="Attach files"
						className="inline-flex size-7 items-center justify-center rounded-md text-text-tertiary hover:bg-bg-3 hover:text-text-primary disabled:opacity-50"
					>
						<Paperclip className="size-3.5" />
					</button>
					<button
						type="button"
						onClick={() => folderInputRef.current?.click()}
						disabled={disabled || isProcessing}
						title="Upload folder"
						aria-label="Upload folder"
						className="inline-flex size-7 items-center justify-center rounded-md text-text-tertiary hover:bg-bg-3 hover:text-text-primary disabled:opacity-50"
					>
						<FolderOpen className="size-3.5" />
					</button>
				</>
			) : (
				<ImageUploadButton
					onFilesSelected={onAddImages}
					disabled={disabled || isProcessing}
				/>
			)}
			<button
				type="button"
				onClick={toggleRecording}
				disabled={disabled || isTranscribing}
				title={isRecording ? 'Stop voice recording' : 'Voice input (speak your prompt)'}
				aria-label={isRecording ? 'Stop voice recording' : 'Voice input'}
				className={cn(
					'inline-flex size-7 items-center justify-center rounded-md transition-colors disabled:opacity-50',
					isRecording
						? 'bg-red-500/20 text-red-500 animate-pulse'
						: 'text-text-tertiary hover:bg-bg-3 hover:text-text-primary',
				)}
			>
				{isTranscribing ? (
					<Loader2 className="size-3.5 animate-spin" />
				) : isRecording ? (
					<Square className="size-3 fill-current" />
				) : (
					<Mic className="size-3.5" />
				)}
			</button>
		</div>
	);

	if (isCompact) {
		return (
			<div className={cn('flex flex-col', className)} {...dragHandlers}>
				{hiddenFileInputs}
				{aboveContent}
				<CreditsBanner
					limitsData={limitsData}
					onConnectCloudflare={onConnectCloudflare}
				>
					<div className="min-h-10 rounded-xl transition-all duration-200 bg-bg-4 dark:bg-kumo-elevated border box-border">
						<form ref={formRef} onSubmit={handleSubmit} onPaste={handlePaste}>
							<div className="relative flex flex-col">
								{dragOverlay}
								{(images.length > 0 || attachedFiles.length > 0) && (
									<div className="flex flex-col gap-1.5 px-2.5 pt-2">
										{images.length > 0 && (
											<ImageAttachmentPreview
												images={images}
												onRemove={onRemoveImage}
												compact={compactImagePreview}
											/>
										)}
										<FileChips files={attachedFiles} onRemove={onRemoveFile} />
									</div>
								)}
								<textarea
									value={value}
									onChange={(e) => {
										handleTextChange(e.target.value);
										autoResize(e.currentTarget);
									}}
									onKeyDown={handleKeyDown}
									onPaste={handlePaste}
									disabled={disabled}
									placeholder={resolvedPlaceholder}
									rows={1}
									className="w-full bg-transparent rounded-xl px-3 py-2.5 text-sm leading-5 ring-0 outline-none text-text-primary placeholder:text-text-primary/50! disabled:opacity-50 disabled:cursor-not-allowed resize-none overflow-y-auto no-scrollbar min-h-10 max-h-[120px] group"
									style={{
										height: '40px',
										minHeight: '40px',
									}}
									ref={(textarea) => {
										(
											internalTextareaRef as React.MutableRefObject<HTMLTextAreaElement | null>
										).current = textarea;
										if (textarea) autoResize(textarea);
									}}
								/>
								<div className="flex items-center justify-between gap-2 px-2 pb-2 pt-0.5">
									<div className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar">
										{mediaButtons}
										{modelTier && onModelTierChange && (
											<ModelTierSelector
												value={modelTier}
												onChange={onModelTierChange}
												disabled={disabled}
												compact
											/>
										)}
									</div>
									<div className="flex items-center gap-1.5 shrink-0">
										{rightActions}
										<OrangeButton
											type="submit"
											shape="square"
											size="sm"
											disabled={!canSubmit || disabled || submitDisabled}
											aria-label="Send message"
											title="Send message"
											icon={
												submitIcon ?? (
													<ArrowRightIcon className="size-4" />
												)
											}
										/>
									</div>
								</div>
							</div>
						</form>
					</div>
				</CreditsBanner>
			</div>
		);
	}

	// Expanded variant (Home)
	return (
		<CreditsBanner
			limitsData={limitsData}
			onConnectCloudflare={onConnectCloudflare}
			className={cn('w-full z-10', className)}
			radius={borderRadius}
		>
			{hiddenFileInputs}
			<div
				className="w-full rounded-[18px] bg-bg-4 dark:bg-kumo-elevated cursor-text border transition-all duration-200 shadow-sm"
				onClick={(e) => {
					const target = e.target as HTMLElement;
					if (
						target.closest(
							'button, a, input, textarea, select, label, [role="button"], [role="radio"]',
						)
					) {
						return;
					}
					internalTextareaRef.current?.focus();
				}}
			>
				<form
					ref={formRef}
					onSubmit={handleSubmit}
					onPaste={handlePaste}
					className="flex z-10 flex-col w-full min-h-[136px] bg-bg-4 ring-0 dark:bg-kumo-elevated rounded-[18px] p-4 transition-all duration-200"
				>
					<div
						className={cn(
							'flex-1 flex flex-col relative',
							isDragging &&
								'ring-2 ring-brand ring-offset-2 rounded-lg',
						)}
						{...dragHandlers}
					>
						{dragOverlay}
						<textarea
							className="w-full resize-none ring-0 z-20 outline-0 placeholder:text-text-primary/60 text-text-primary group"
							value={value}
							placeholder={resolvedPlaceholder}
							autoFocus
							ref={(textarea) => {
								(
									internalTextareaRef as React.MutableRefObject<HTMLTextAreaElement | null>
								).current = textarea;
								if (textarea) autoResize(textarea);
							}}
							onChange={(e) => {
								handleTextChange(e.target.value);
								autoResize(e.currentTarget);
							}}
							onPaste={handlePaste}
							onInput={(e) =>
								autoResize(
									e.currentTarget as HTMLTextAreaElement,
								)
							}
							onKeyDown={handleKeyDown}
							disabled={disabled}
						/>
						{(images.length > 0 || attachedFiles.length > 0) && (
							<div className="mt-3 flex flex-col gap-2">
								{images.length > 0 && (
									<ImageAttachmentPreview
										images={images}
										onRemove={onRemoveImage}
										compact={compactImagePreview}
									/>
								)}
								<FileChips files={attachedFiles} onRemove={onRemoveFile} />
							</div>
						)}
					</div>
					<div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-1">
						<div className="flex items-center gap-2 flex-wrap">
							{leftActions}
							{modelTier && onModelTierChange && (
								<ModelTierSelector
									value={modelTier}
									onChange={onModelTierChange}
									disabled={disabled}
								/>
							)}
						</div>
						<div className="flex items-center gap-2 ml-auto">
							{rightActions}
							{mediaButtons}
							<OrangeButton
								type="submit"
								shape="square"
								size="sm"
								disabled={!canSubmit || disabled || submitDisabled}
								aria-label="Send message"
								title="Send message"
								className="size-7!"
								icon={
									submitIcon ?? (
										<ArrowRightIcon className="size-5" />
									)
								}
							/>
						</div>
					</div>
				</form>
			</div>
		</CreditsBanner>
	);
}
