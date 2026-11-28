import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';

export async function transcribeAudioBlob(blob: Blob, filename = 'voice.webm'): Promise<string> {
	const formData = new FormData();
	formData.append('audio', new File([blob], filename, { type: blob.type || 'audio/webm' }));
	const res = await fetch('/api/ai/transcribe', {
		method: 'POST',
		credentials: 'include',
		body: formData,
	});
	const json = (await res.json()) as { success?: boolean; data?: { text?: string }; error?: string };
	if (!res.ok || !json.success) {
		throw new Error(json.error || 'Voice transcription failed');
	}
	return json.data?.text ?? '';
}

export function useVoiceInput(onTranscript: (text: string) => void) {
	const [isRecording, setIsRecording] = useState(false);
	const [isTranscribing, setIsTranscribing] = useState(false);
	const recorderRef = useRef<MediaRecorder | null>(null);
	const chunksRef = useRef<Blob[]>([]);

	const stopRecording = useCallback(() => {
		const recorder = recorderRef.current;
		if (recorder && recorder.state !== 'inactive') {
			recorder.stop();
		}
		setIsRecording(false);
	}, []);

	const startRecording = useCallback(async () => {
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
				if (blob.size < 500) return;

				setIsTranscribing(true);
				try {
					const text = await transcribeAudioBlob(blob);
					if (text) {
						onTranscript(text);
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
	}, [onTranscript]);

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
