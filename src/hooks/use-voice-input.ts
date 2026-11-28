import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api-client';

interface SpeechRecognitionAlternativeLike {
	transcript: string;
}

interface SpeechRecognitionResultLike {
	isFinal: boolean;
	0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
	resultIndex: number;
	results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
	continuous: boolean;
	interimResults: boolean;
	lang: string;
	onresult: ((event: SpeechRecognitionEventLike) => void) | null;
	onerror: ((event: { error?: string }) => void) | null;
	onend: (() => void) | null;
	start: () => void;
	stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
	if (typeof window === 'undefined') return null;
	const w = window as unknown as {
		SpeechRecognition?: SpeechRecognitionCtor;
		webkitSpeechRecognition?: SpeechRecognitionCtor;
	};
	return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useVoiceInput(
	currentValue: string,
	onValueChange: (nextValue: string) => void,
) {
	const [isRecording, setIsRecording] = useState(false);
	const [isTranscribing, setIsTranscribing] = useState(false);
	const recorderRef = useRef<MediaRecorder | null>(null);
	const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
	const chunksRef = useRef<Blob[]>([]);
	const baseTextRef = useRef('');
	const latestValueRef = useRef(currentValue);
	latestValueRef.current = currentValue;

	const stopRecording = useCallback(() => {
		if (recognitionRef.current) {
			try {
				recognitionRef.current.stop();
			} catch {
				// Ignore stop errors
			}
			recognitionRef.current = null;
		}
		const recorder = recorderRef.current;
		if (recorder && recorder.state !== 'inactive') {
			recorder.stop();
		}
		setIsRecording(false);
	}, []);

	const startWhisperFallback = useCallback(async () => {
		if (!navigator.mediaDevices?.getUserMedia) {
			toast.error('Microphone access is not supported in this browser.');
			return;
		}
		try {
			const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
			const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
				? 'audio/webm;codecs=opus'
				: MediaRecorder.isTypeSupported('audio/mp4')
					? 'audio/mp4'
					: '';
			const recorder = mimeType
				? new MediaRecorder(stream, { mimeType })
				: new MediaRecorder(stream);

			chunksRef.current = [];
			recorder.ondataavailable = (e) => {
				if (e.data.size > 0) chunksRef.current.push(e.data);
			};
			recorder.onstop = async () => {
				stream.getTracks().forEach((t) => t.stop());
				const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
				chunksRef.current = [];
				if (blob.size < 400) return;

				setIsTranscribing(true);
				try {
					const text = await apiClient.transcribeAudio(blob);
					if (text) {
						const base = latestValueRef.current.trim();
						onValueChange(base ? `${base} ${text}` : text);
					} else {
						toast.info('No speech detected.');
					}
				} catch (err) {
					toast.error(err instanceof Error ? err.message : 'Voice transcription failed');
				} finally {
					setIsTranscribing(false);
				}
			};

			recorderRef.current = recorder;
			recorder.start();
			setIsRecording(true);
		} catch {
			toast.error('Microphone permission denied.');
		}
	}, [onValueChange]);

	const startRecording = useCallback(async () => {
		const SpeechCtor = getSpeechRecognitionCtor();
		if (!SpeechCtor) {
			await startWhisperFallback();
			return;
		}

		try {
			const recognition = new SpeechCtor();
			recognition.continuous = true;
			recognition.interimResults = true;
			recognition.lang = navigator.language || 'en-US';
			baseTextRef.current = latestValueRef.current.trim();

			let finalTranscript = '';

			recognition.onresult = (event) => {
				let interim = '';
				for (let i = event.resultIndex; i < event.results.length; i++) {
					const result = event.results[i];
					const piece = result[0]?.transcript ?? '';
					if (result.isFinal) {
						finalTranscript += piece;
					} else {
						interim += piece;
					}
				}
				const spoken = `${finalTranscript}${interim}`.trim();
				const base = baseTextRef.current;
				onValueChange(base ? (spoken ? `${base} ${spoken}` : base) : spoken);
			};

			recognition.onerror = (event) => {
				const err = event.error || '';
				if (err === 'not-allowed' || err === 'service-not-allowed') {
					toast.error('Microphone permission denied.');
					setIsRecording(false);
					recognitionRef.current = null;
					return;
				}
				if (err === 'network' || err === 'audio-capture') {
					recognitionRef.current = null;
					setIsRecording(false);
					void startWhisperFallback();
				}
			};

			recognition.onend = () => {
				setIsRecording(false);
				recognitionRef.current = null;
			};

			recognitionRef.current = recognition;
			recognition.start();
			setIsRecording(true);
		} catch {
			await startWhisperFallback();
		}
	}, [onValueChange, startWhisperFallback]);

	const toggleRecording = useCallback(() => {
		if (isRecording) {
			stopRecording();
		} else {
			void startRecording();
		}
	}, [isRecording, startRecording, stopRecording]);

	return {
		isRecording,
		isTranscribing,
		toggleRecording,
	};
}
