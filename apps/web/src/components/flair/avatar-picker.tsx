"use client";

// The Loadout's avatar picker (#434): the Steam picture, a TF2 class
// portrait on a TF2 paint, or "My loadout" (the player's own head and
// shoulders as worn in game). The preview shows the picture large and at the
// sizes lists use. A dialog on a computer, a sheet of half the screen on a
// phone. The saved picture becomes the profile's avatar everywhere.

import {
	type AvatarChoice,
	type AvatarChoiceBody,
	type AvatarClass,
	type AvatarKind,
	type AvatarPaintId,
	classPortraitPath,
} from "@hype/contracts/avatar-choice";
import type { WornLooks } from "@hype/contracts/worn-look";
import {
	BottomSheet,
	SheetBody,
	SheetFooter,
} from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { cn } from "@hype/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useState } from "react";

import { PlayerPicture } from "@/components/player/player-picture";
import { useCatalog } from "@/components/tf2/use-catalog";
import { wornSpec } from "@/components/worn-look/worn-spec";
import { useInvalidateMe } from "@/hooks/use-me";
import { api, errorMessage } from "@/lib/api-client";
import {
	removeUpload,
	uploadErrorText,
	uploadPicture,
} from "@/lib/media-upload";
import { toast } from "@/lib/toast";
import {
	ClassChoices,
	LoadoutChoices,
	type LoadoutState,
	PaintChoices,
} from "./avatar-options";
import { drawLoadoutAvatar } from "./avatar-still";

export const AVATAR_CHOICE_KEY = ["avatar-choice"] as const;
/** Shared with the profile's "Worn in game" card and the podium. */
const wornKey = (steamId: string) => ["worn-look", steamId] as const;

const KINDS: { kind: AvatarKind; name: string; note: string }[] = [
	{ kind: "steam", name: "Steam avatar", note: "Your Steam profile picture." },
	{
		kind: "class",
		name: "TF2 class portrait",
		note: "A class on a TF2 paint.",
	},
	{
		kind: "loadout",
		name: "My loadout",
		note: "Your look from the Titan servers.",
	},
];

const DEFAULT_CLASS: AvatarClass = "soldier";
const DEFAULT_PAINT: AvatarPaintId = "team-spirit-red";

/** The "My loadout" picture of one class: drawn once, then kept. */
function useLoadoutPicture(
	looks: WornLooks | undefined,
	tfClass: AvatarClass | null,
	active: boolean
) {
	const look = looks?.looks.find((l) => l.class === tfClass) ?? null;
	const { catalog, state } = useCatalog(
		look?.class ?? DEFAULT_CLASS,
		active && look !== null
	);
	const spec = useMemo(
		() => (catalog && look ? wornSpec(catalog, look) : null),
		[catalog, look]
	);
	const [drawn, setDrawn] = useState<{
		blob: Blob | null;
		tfClass: AvatarClass;
		url: string | null;
	} | null>(null);
	useEffect(() => {
		if (!(spec && look)) {
			return;
		}
		let live = true;
		let url: string | null = null;
		drawLoadoutAvatar(spec, look.team)
			.catch(() => null)
			.then((blob) => {
				if (!live) {
					return;
				}
				url = blob ? URL.createObjectURL(blob) : null;
				setDrawn({ blob, tfClass: look.class, url });
			});
		return () => {
			live = false;
			if (url) {
				URL.revokeObjectURL(url);
			}
		};
	}, [spec, look]);
	const mine = drawn?.tfClass === tfClass ? drawn : null;
	return {
		blob: mine?.blob ?? null,
		drawing: look !== null && state !== "failed" && mine === null,
		failed: state === "failed" || (mine !== null && mine.blob === null),
		url: mine?.url ?? null,
	};
}

/** Uploads the drawn picture, then names it as the avatar. */
async function saveLoadout(blob: Blob, tfClass: AvatarClass) {
	const type = blob.type || "image/webp";
	const file = new File([blob], `avatar.${type.split("/")[1] ?? "webp"}`, {
		type,
	});
	const upload = await uploadPicture(file);
	try {
		return await api.put<AvatarChoice>("/api/core/avatar", {
			kind: "loadout",
			tfClass,
			upload: upload.id,
		} satisfies AvatarChoiceBody);
	} catch (error) {
		removeUpload(upload.id).catch(() => undefined);
		throw error;
	}
}

/** The player's worn looks, the class picked among them and its picture. */
function useLookChoice({
	active,
	lookClass,
	open,
	saved,
	steamId,
}: {
	active: boolean;
	lookClass: AvatarClass | null;
	open: boolean;
	saved: AvatarChoice | undefined;
	steamId: string;
}) {
	const worn = useQuery({
		enabled: open,
		queryFn: () => api.get<WornLooks>(`/api/worn-look/players/${steamId}`),
		queryKey: wornKey(steamId),
		retry: 1,
		staleTime: 5 * 60_000,
	});
	const looks = worn.data?.looks ?? [];
	const savedLook =
		saved?.kind === "loadout" && looks.some((l) => l.class === saved.tfClass)
			? saved.tfClass
			: null;
	const picked = lookClass ?? savedLook ?? looks[0]?.class ?? null;
	const picture = useLoadoutPicture(worn.data, picked, open && active);
	let state: LoadoutState = { looks, state: "ready" };
	if (worn.isPending) {
		state = { state: "loading" };
	} else if (worn.isError) {
		state = { retry: () => worn.refetch(), state: "error" };
	} else if (looks.length === 0) {
		state = { state: "none" };
	}
	return { picked, picture, state };
}

/** The picture large, then at the sizes of a post and of a list row. */
function Preview({
	name,
	picture,
	pending,
}: {
	name: string;
	picture: string | null;
	/** The picture is still being drawn. */
	pending: boolean;
}) {
	return (
		<div className="flex items-end gap-4 md:flex-col md:items-start">
			{/* Room for the seasonal hat (#1194): it rises about a quarter of the
			    picture above it and a fifth to its left, past the sheet's and the
			    dialog's padding, where it was cut off or covered the description. */}
			<div className="shrink-0 pt-6 pl-2 md:pt-8">
				{pending ? (
					<span
						aria-hidden="true"
						className="block size-28 animate-pulse rounded-full bg-muted md:size-40"
					/>
				) : (
					<PlayerPicture
						className="size-28 md:size-40"
						context="profile"
						player={{ avatar: picture, name }}
					/>
				)}
			</div>
			<div className="flex items-end gap-3 pb-1">
				<PlayerPicture className="size-10" player={{ avatar: picture, name }} />
				<PlayerPicture className="size-6" player={{ avatar: picture, name }} />
			</div>
		</div>
	);
}

/** Steam, class portrait or My loadout. */
function KindChoices({
	onPick,
	saved,
	tried,
}: {
	onPick: (kind: AvatarKind) => void;
	saved: AvatarKind | undefined;
	tried: AvatarKind;
}) {
	return (
		<fieldset className="grid gap-2 sm:grid-cols-3">
			<legend className="sr-only">Avatar</legend>
			{KINDS.map((option) => (
				<button
					aria-pressed={tried === option.kind}
					className={cn(
						"rounded-lg border border-border p-3 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
						tried === option.kind && "border-foreground bg-muted"
					)}
					key={option.kind}
					onClick={() => onPick(option.kind)}
					type="button"
				>
					<span className="flex items-center gap-1.5 font-medium text-sm">
						{option.name}
						{saved === option.kind ? (
							<CheckIcon aria-label="Wearing" className="size-3.5" />
						) : null}
					</span>
					<span className="block text-muted-foreground text-xs">
						{option.note}
					</span>
				</button>
			))}
		</fieldset>
	);
}

/** The body to save for what is tried on. */
function bodyOf(
	tried: AvatarKind,
	portrait: { paint: AvatarPaintId; tfClass: AvatarClass }
): AvatarChoiceBody {
	return tried === "class" ? { kind: "class", ...portrait } : { kind: "steam" };
}

/** True when what is tried on is what the player wears. */
function isWorn(
	saved: AvatarChoice | undefined,
	tried: AvatarKind,
	portrait: { paint: AvatarPaintId; tfClass: AvatarClass }
): boolean {
	if (!saved || saved.kind !== tried) {
		return false;
	}
	if (tried === "class") {
		return saved.tfClass === portrait.tfClass && saved.paint === portrait.paint;
	}
	// A loadout picture is drawn again from the latest look: always savable.
	return tried === "steam";
}

export function AvatarPicker({
	name,
	onOpenChange,
	open,
	steamId,
}: {
	name: string;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	steamId: string;
}) {
	const phone = useIsMobile();
	const router = useRouter();
	const queryClient = useQueryClient();
	const invalidateMe = useInvalidateMe();
	const current = useQuery({
		queryFn: () => api.get<AvatarChoice>("/api/core/avatar"),
		queryKey: AVATAR_CHOICE_KEY,
	});
	const saved = current.data;
	const [kind, setKind] = useState<AvatarKind | null>(null);
	const [tfClass, setClass] = useState<AvatarClass | null>(null);
	const [paint, setPaint] = useState<AvatarPaintId | null>(null);
	const [lookClass, setLookClass] = useState<AvatarClass | null>(null);

	const tried = kind ?? saved?.kind ?? "steam";
	const portrait = {
		paint: paint ?? saved?.paint ?? DEFAULT_PAINT,
		tfClass: tfClass ?? saved?.tfClass ?? DEFAULT_CLASS,
	};
	const look = useLookChoice({
		active: tried === "loadout",
		lookClass,
		open,
		saved,
		steamId,
	});
	const loadout = look.picture;

	function close(next: boolean) {
		if (!next) {
			setKind(null);
			setClass(null);
			setPaint(null);
			setLookClass(null);
		}
		onOpenChange(next);
	}

	const save = useMutation({
		mutationFn: (): Promise<AvatarChoice> =>
			tried === "loadout" && loadout.blob && look.picked
				? saveLoadout(loadout.blob, look.picked)
				: api.put<AvatarChoice>("/api/core/avatar", bodyOf(tried, portrait)),
		onError: (error) => {
			toast.error(
				tried === "loadout"
					? uploadErrorText(error)
					: errorMessage(error, "Your avatar could not be saved.")
			);
		},
		onSuccess: (choice) => {
			queryClient.setQueryData(AVATAR_CHOICE_KEY, choice);
			invalidateMe();
			// Pages drawn on the server show the new picture too.
			router.refresh();
			toast.success("Avatar saved. It shows everywhere on titan.tf now.");
			close(false);
		},
	});

	const pictures: Record<AvatarKind, string | null> = {
		class: classPortraitPath(portrait.tfClass, portrait.paint),
		loadout: loadout.url,
		steam: saved?.steamAvatar ?? null,
	};
	const wearing = isWorn(saved, tried, portrait);
	const ready =
		saved !== undefined &&
		(tried !== "loadout" || (loadout.blob !== null && look.picked !== null));

	const preview = (
		<Preview
			name={name}
			pending={tried === "loadout" && !loadout.url}
			picture={pictures[tried]}
		/>
	);
	const kinds = (
		<KindChoices onPick={setKind} saved={saved?.kind} tried={tried} />
	);
	const options: Record<AvatarKind, ReactNode> = {
		class: (
			<div className="space-y-4">
				<ClassChoices
					onPick={setClass}
					paint={portrait.paint}
					picked={portrait.tfClass}
				/>
				<PaintChoices onPick={setPaint} picked={portrait.paint} />
			</div>
		),
		loadout: (
			<LoadoutChoices
				drawing={loadout.drawing}
				failed={loadout.failed}
				looks={look.state}
				onPick={setLookClass}
				picked={look.picked}
			/>
		),
		steam: (
			<p className="text-muted-foreground text-sm">
				Your Steam profile picture, updated each time you sign in.
			</p>
		),
	};
	const action = (
		<Button
			disabled={!ready || wearing || save.isPending}
			onClick={() => save.mutate()}
		>
			{wearing ? <CheckIcon aria-hidden="true" /> : null}
			{wearing ? "Wearing" : "Use this avatar"}
		</Button>
	);

	if (phone) {
		return (
			<BottomSheet onOpenChange={close} open={open} title="Avatar">
				<SheetBody className="space-y-4 px-4 py-3">
					{preview}
					{kinds}
					{options[tried]}
				</SheetBody>
				<SheetFooter className="grid px-4">{action}</SheetFooter>
			</BottomSheet>
		);
	}
	return (
		<Dialog onOpenChange={close} open={open}>
			<DialogContent className="gap-5 p-6 sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle>Avatar</DialogTitle>
					<DialogDescription>
						The picture next to your name everywhere on titan.tf.
					</DialogDescription>
				</DialogHeader>
				<div className="grid grid-cols-[11rem_minmax(0,1fr)] gap-8">
					<div className="space-y-4">
						{preview}
						<div className="grid">{action}</div>
					</div>
					<div className="max-h-[min(34rem,70dvh)] space-y-4 overflow-y-auto overscroll-contain p-1">
						{kinds}
						{options[tried]}
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}
