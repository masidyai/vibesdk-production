import {
	Dialog,
	DialogClose,
	DialogDescription,
	DialogRoot,
	DialogTitle,
} from '@cloudflare/kumo';
import { XIcon } from '@phosphor-icons/react';
import { CustomDomainPanel } from './custom-domain-panel';

interface CustomDomainModalProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	appId: string;
	appTitle?: string;
}

export function CustomDomainModal({
	open,
	onOpenChange,
	appId,
	appTitle,
}: CustomDomainModalProps) {
	return (
		<DialogRoot open={open} onOpenChange={onOpenChange}>
			<Dialog className="sm:max-w-xl max-h-[85vh] overflow-y-auto">
				<div className="flex items-start justify-between pb-3 border-b border-kumo-line">
					<div>
						<DialogTitle>Custom Domains & Settings</DialogTitle>
						<DialogDescription className="mt-1 text-kumo-subtle text-sm">
							{appTitle
								? `Connect your own domains and SSL certificates for "${appTitle}"`
								: 'Connect your own domains and SSL certificates'}
						</DialogDescription>
					</div>
					<DialogClose
						render={
							<button
								type="button"
								className="rounded-sm opacity-70 transition-opacity hover:opacity-100 p-1.5 text-kumo-subtle hover:text-kumo-default"
								aria-label="Close"
							>
								<XIcon className="size-4" />
							</button>
						}
					/>
				</div>
				<div className="mt-4">
					<CustomDomainPanel appId={appId} />
				</div>
			</Dialog>
		</DialogRoot>
	);
}
