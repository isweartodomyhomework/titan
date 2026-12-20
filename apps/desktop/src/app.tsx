import { useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import {
	lazy,
	Suspense,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { toast } from "sonner";

import { AgeQuestion } from "./components/age-question";
import { InstallProvider } from "./components/install-provider";
import { LegacyDlc } from "./components/legacy-dlc";
import type { PageId } from "./components/sidebar";
import { isPage, Sidebar } from "./components/sidebar";
import { SiteConnect } from "./components/site-connect";
import { TitleBar } from "./components/title-bar";
import { UpdatePrompt } from "./components/update-prompt";
import { useAccountSettings } from "./lib/account-settings";
import { useQuietPage } from "./lib/activity";
import { needsAge } from "./lib/age";
import { useFavoritesListener } from "./lib/favorites";
import { useGameRunWatch } from "./lib/game-run";
import { useLiveUpdates } from "./lib/live";
import { movedNote } from "./lib/moved-packs";
import { pushPage, startHistory } from "./lib/nav-history";
import {
	setCustomising,
	useCustomising,
	useNavLayoutSync,
} from "./lib/nav-layout-store";
import {
	keys,
	useContent,
	useContentProgressListener,
	useEvent,
	useSettings,
} from "./lib/queries";
import { dismissSplash } from "./lib/splash";
import { call, errorCode, errorMessage } from "./lib/tauri";
import { useCaptionMode, useWindowChromeSync } from "./lib/window-chrome";
import { AccountPage } from "./pages/account";
import { ChatPage } from "./pages/chat";
import { ContentPage } from "./pages/content";
import { CustomPage } from "./pages/custom";
import { HomePage } from "./pages/home";
import { HudsPage } from "./pages/huds";
import { SettingsPage } from "./pages/settings";
import { SitePage } from "./pages/site";

// The Feed draws the website's own components (#677): its own chunk.
const FeedPage = lazy(() =>
	import("./pages/feed").then((m) => ({ default: m.FeedPage }))
);

/**
 * What the address shows: a page, one download (`downloads/<key>`) or a
 * titan.tf page (`site/u/<steamId>`).
 */
interface Place {
	item: string | null;
	page: PageId;
}

function placeOf(hash: string): Place | null {
	const [head = "", ...rest] = hash.split("/");
	// The Servers page is the site's Play page now (#944): old links land there.
	if (head === "servers") {
		return { item: "servers", page: "site" };
	}
	const page = head === "content" ? "downloads" : head;
	if (!isPage(page)) {
		return null;
	}
	const item =
		page === "downloads" || page === "site" ? rest.join("/") || null : null;
	return { item, page };
}

const HOME: Place = { item: null, page: "home" };
const currentPlace = () => placeOf(window.location.hash.slice(1)) ?? HOME;
const hashOf = ({ item, page }: Place) => (item ? `${page}/${item}` : page);

/**
 * Updates outdated packs once per session when enabled in settings — as soon
 * as the server is reachable (an offline start retries on the next refetch)
 * and the account was asked, so a switch turned off on titan.tf counts.
 * Failures are toasted; they don't depend on the Downloads page being open.
 */
function useAutoUpdate() {
	const settings = useSettings();
	const content = useContent();
	const started = useRef<boolean>(false);
	useEffect(() => {
		if (
			started.current ||
			!(settings.data?.autoUpdateContent && content.data) ||
			content.data.offlineReason
		) {
			return;
		}
		started.current = true;
		const outdated = content.data.packs.filter((p) => p.status === "outdated");
		if (outdated.length === 0) {
			return;
		}
		(async () => {
			const ready = await call("settings_ready").catch(() => settings.data);
			if (!ready?.autoUpdateContent) {
				started.current = false;
				return;
			}
			for (const pack of outdated) {
				try {
					// biome-ignore lint/performance/noAwaitInLoops: sequential by design
					const { moved } = await call("install_content_pack", {
						key: pack.key,
					});
					toast.success(`${pack.name} updated`, {
						description: movedNote(moved),
					});
				} catch (error) {
					// A HUD waits for TF2 to close: the next start updates it.
					if (!["CANCELLED", "GAME_RUNNING"].includes(errorCode(error) ?? "")) {
						toast.error(`Couldn't update ${pack.name}: ${errorMessage(error)}`);
					}
				}
			}
			await content.refetch();
		})();
	}, [settings.data, content.data, content]);
}

export function App() {
	const [place, setPlace] = useState<Place>(currentPlace);
	const { item, page } = place;
	const caption = useCaptionMode();
	useWindowChromeSync();
	useContentProgressListener();
	useFavoritesListener();
	useAccountSettings();
	useLiveUpdates();
	useGameRunWatch();
	useQuietPage();
	useAutoUpdate();
	useNavLayoutSync();
	const customising = useCustomising();

	// Each page change is a history entry, so Back and Forward work.
	const go = useCallback((id: string) => {
		const next = placeOf(id);
		if (next) {
			setPlace(next);
			pushPage(hashOf(next));
		}
	}, []);

	// The shell is on screen: the startup splash (index.html) fades out.
	useEffect(() => {
		dismissSplash();
	}, []);

	useEffect(() => {
		startHistory(hashOf(currentPlace()));
		const onHash = () => setPlace(currentPlace());
		window.addEventListener("hashchange", onHash);
		return () => window.removeEventListener("hashchange", onHash);
	}, []);

	const onAuthError = useCallback((code: string) => {
		toast.error(`Sign-in failed (${code})`);
	}, []);
	useEvent("auth://error", onAuthError);

	// Signing in or out changes everything account-bound (chat included).
	const client = useQueryClient();
	const onAuthChanged = useCallback(
		(signedIn: boolean) => {
			client.resetQueries({ queryKey: keys.notifications });
			client.resetQueries({ queryKey: keys.sessions });
			client.resetQueries({ queryKey: ["chat"] });
			client
				.fetchQuery({
					queryFn: () => call("get_account"),
					queryKey: keys.account,
					staleTime: 0,
				})
				.then((account) => {
					// A new account is welcomed once it confirmed its age.
					if (signedIn && account && !needsAge(account)) {
						toast.success(`Signed in as ${account.user.name}`);
					}
				})
				.catch(() => undefined);
		},
		[client]
	);
	useEvent("auth://changed", onAuthChanged);

	// "Sign in" on a titan.tf page inside the launcher: one sign-in for both.
	const onSiteSignIn = useCallback(() => {
		call("start_sign_in")
			.then(() => toast.info("Continue signing in in your browser"))
			.catch((error: unknown) => toast.error(errorMessage(error)));
	}, []);
	useEvent("site://sign-in", onSiteSignIn);

	return (
		<InstallProvider>
			<div
				className="flex h-full flex-col bg-background text-foreground"
				data-caption={caption}
			>
				<div className="flex min-h-0 flex-1">
					<Sidebar caption={caption} item={item} onNavigate={go} page={page} />
					<div
						className={cn(
							"relative flex min-w-0 flex-1 flex-col",
							caption === "native" && "pt-2"
						)}
					>
						{/* #710: the page runs up behind the window buttons (Windows)
						    or the top of the window (macOS), which floats over it
						    as a drag region; pages leave --ln-caption of room. */}
						{caption === "custom" ? <TitleBar /> : null}
						{caption === "overlay" ? (
							<div
								className="absolute inset-x-0 top-0 z-30 h-(--ln-caption)"
								data-slot="window-caption"
								data-tauri-drag-region
							/>
						) : null}
						<div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
							<main
								className="@container flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
								inert={customising}
							>
								<LegacyDlc />
								{page === "home" && <HomePage onGo={go} />}
								{page === "downloads" && <ContentPage item={item} onGo={go} />}
								{page === "huds" && <HudsPage onGo={go} />}
								{page === "custom" && <CustomPage />}
								{page === "chat" && <ChatPage />}
								{page === "account" && <AccountPage />}
								{page === "settings" && <SettingsPage />}
								{page === "feed" && (
									<Suspense fallback={null}>
										<FeedPage />
									</Suspense>
								)}
								{page === "site" && (
									<SitePage
										feed={false}
										inset={caption === "custom"}
										path={`/${item ?? ""}`}
										visit={place}
									/>
								)}
							</main>
							{customising ? (
								// The page steps back while the sidebar is being arranged;
								// a click on it is done, like outside a menu.
								<button
									aria-hidden="true"
									className="fade-in absolute inset-0 animate-in bg-background/70 duration-150"
									onClick={() => setCustomising(false)}
									tabIndex={-1}
									type="button"
								/>
							) : null}
						</div>
					</div>
				</div>
				<AgeQuestion page={page} />
				<SiteConnect />
				<UpdatePrompt />
			</div>
		</InstallProvider>
	);
}
