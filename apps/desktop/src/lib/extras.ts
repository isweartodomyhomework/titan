// Titan art that is a page of titan.tf, not a download: the Downloads page
// opens it inside the launcher.
import { type Art, artIn } from "./pack-art";

export const BRAND_KIT: {
	art: Art;
	description: string;
	meta: string;
	name: string;
	/** Its page on titan.tf. */
	path: string;
} = {
	art: artIn("/extras/brand", 0, "/packs/core/logo.webp"),
	description:
		"The Titan sword, app icons, lockups, colours and wallpapers, with usage notes.",
	meta: "Logos, icons and wallpapers",
	name: "Brand Kit",
	path: "/brand",
};
