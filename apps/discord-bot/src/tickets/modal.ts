// The forms of /bug and /ticket (Discord modals), and reading one that was
// sent. The form's custom_id says which of the two it is; who sent it always
// comes from the signed interaction, never from the form.
import { z } from "zod";

import {
	type Interaction,
	type InteractionResponse,
	ResponseType,
} from "../interaction";
import {
	TICKET_KINDS,
	type TicketFile,
	type TicketInput,
	type TicketKind,
} from "./backend";

/* ------------------------------ Discord types ----------------------------- */

const Component = { FileUpload: 19, Label: 18, TextInput: 4 } as const;
const TextStyle = { Paragraph: 2, Short: 1 } as const;

/** Files one ticket takes (the backend's limit, ticket-attachments.ts). */
const MAX_FILES = 3;
const MAX_MESSAGE = 4000;
const MAX_DETAILS = 1500;
const MAX_SUBJECT = 100;

interface TextField {
	description?: string;
	id: string;
	label: string;
	max: number;
	placeholder: string;
	required: boolean;
	style: (typeof TextStyle)[keyof typeof TextStyle];
}

const textField = (field: TextField) => ({
	component: {
		custom_id: field.id,
		max_length: field.max,
		placeholder: field.placeholder,
		required: field.required,
		style: field.style,
		type: Component.TextInput,
	},
	...(field.description ? { description: field.description } : {}),
	label: field.label,
	type: Component.Label,
});

const fileField = {
	component: {
		custom_id: "files",
		max_values: MAX_FILES,
		min_values: 0,
		required: false,
		type: Component.FileUpload,
	},
	description: "Pictures, short videos or text logs, 10 MB each",
	label: "Screenshots or files",
	type: Component.Label,
};

const FORMS: Record<TicketKind, { components: unknown[]; title: string }> = {
	bug: {
		components: [
			textField({
				id: "message",
				label: "What went wrong?",
				max: MAX_MESSAGE,
				placeholder: "What you did, what you expected and what happened",
				required: true,
				style: TextStyle.Paragraph,
			}),
			textField({
				id: "details",
				label: "Where, and how to see it again",
				max: MAX_DETAILS,
				placeholder: "Server, map or page, steps and links",
				required: false,
				style: TextStyle.Paragraph,
			}),
			fileField,
		],
		title: "Report a bug",
	},
	ticket: {
		components: [
			textField({
				id: "subject",
				label: "Subject",
				max: MAX_SUBJECT,
				placeholder: "In a few words",
				required: true,
				style: TextStyle.Short,
			}),
			textField({
				id: "message",
				label: "Message",
				max: MAX_MESSAGE,
				placeholder: "What can we help with?",
				required: true,
				style: TextStyle.Paragraph,
			}),
			fileField,
		],
		title: "Contact support",
	},
};

const PREFIX = "ticket:";

/** The answer that opens the form. */
export const ticketForm = (kind: TicketKind): InteractionResponse => ({
	data: { custom_id: `${PREFIX}${kind}`, ...FORMS[kind] },
	type: ResponseType.Modal,
});

/** Which form was sent, or null when it is not one of these. */
export function formKind(i: Interaction): TicketKind | null {
	const id = i.data?.custom_id;
	return TICKET_KINDS.find((kind) => id === `${PREFIX}${kind}`) ?? null;
}

/* ------------------------------ a sent form ------------------------------- */

const sentSchema = z.object({
	components: z.array(
		z.object({
			component: z
				.object({
					custom_id: z.string(),
					value: z.string().optional(),
					values: z.array(z.string()).optional(),
				})
				.optional(),
		})
	),
	resolved: z
		.object({
			attachments: z
				.record(
					z.string(),
					z.object({
						filename: z.string(),
						size: z.number(),
						url: z.string(),
					})
				)
				.optional(),
		})
		.optional(),
});

/** What the player wrote and attached, or null when the form cannot be read. */
export function readForm(i: Interaction, kind: TicketKind): TicketInput | null {
	const parsed = sentSchema.safeParse(i.data);
	if (!parsed.success) {
		return null;
	}
	const fields = new Map(
		parsed.data.components.flatMap(({ component }) =>
			component ? [[component.custom_id, component] as const] : []
		)
	);
	const textOf = (id: string) => fields.get(id)?.value?.trim() ?? "";
	const attachments = parsed.data.resolved?.attachments ?? {};
	const files: TicketFile[] = (fields.get("files")?.values ?? [])
		.slice(0, MAX_FILES)
		.flatMap((id) => {
			const file = attachments[id];
			return file
				? [{ name: file.filename, size: file.size, url: file.url }]
				: [];
		});
	const details = textOf("details");
	const subject = textOf("subject");
	return {
		...(details ? { details } : {}),
		files,
		kind,
		message: textOf("message"),
		...(subject ? { subject } : {}),
	};
}
