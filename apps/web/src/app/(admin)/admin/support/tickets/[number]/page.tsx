import { CARD_DESIGNER_POSITION } from "@hype/contracts/card-designers";
import { applicationCategory } from "@hype/contracts/staff-applications";
import type { TicketThread } from "@hype/contracts/support";
import { buttonVariants } from "@hype/ui/components/button";
import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { CardDesignerReviewPanel } from "@/components/support/card-designer-review";
import { ReportReviewPanel } from "@/components/support/report-review";
import { ReportedCommentPanel } from "@/components/support/reported-comment";
import { load } from "@/components/support/server-api";
import { SponsorshipReviewPanel } from "@/components/support/sponsorship-review";
import { StaffDenied } from "@/components/support/staff-denied";
import { TicketGithubPanel } from "@/components/support/ticket-github";
import { TicketReplyBox } from "@/components/support/ticket-reply-box";
import { TicketThreadView } from "@/components/support/ticket-thread";

export const metadata: Metadata = { title: "Ticket" };

const isSponsorship = ({ ticket }: TicketThread) =>
	ticket.ref?.type === "sponsorship" ||
	ticket.category === "Sponsorship Request";

const isCardDesigner = ({ ticket }: TicketThread) =>
	(ticket.ref?.type === "application" &&
		ticket.ref.id === CARD_DESIGNER_POSITION) ||
	ticket.category === applicationCategory(CARD_DESIGNER_POSITION);

export default async function AdminTicketPage({
	params,
}: {
	params: Promise<{ number: string }>;
}) {
	const n = Number.parseInt((await params).number, 10);
	if (!(n > 0)) {
		notFound();
	}
	const res = await load<TicketThread>(`/api/support/admin/tickets/${n}`);
	if (!res.ok && res.status === 404) {
		notFound();
	}
	return (
		<PageContainer className="max-w-4xl">
			<Link
				className={buttonVariants({
					className: "mb-3 -ml-2",
					size: "sm",
					variant: "ghost",
				})}
				href="/admin/support/tickets"
			>
				<ArrowLeftIcon /> Support tickets
			</Link>
			{res.ok ? (
				<>
					<PageHeader title={res.data.ticket.subject} />
					{isSponsorship(res.data) ? (
						<div className="mb-6">
							<SponsorshipReviewPanel
								number={res.data.ticket.number}
								owner={res.data.ticket.owner.name}
							/>
						</div>
					) : null}
					{isCardDesigner(res.data) ? (
						<div className="mb-6">
							<CardDesignerReviewPanel
								number={res.data.ticket.number}
								owner={res.data.ticket.owner.name}
							/>
						</div>
					) : null}
					{isSponsorship(res.data) || isCardDesigner(res.data) ? null : (
						<>
							<ReportReviewPanel
								number={res.data.ticket.number}
								owner={res.data.ticket.owner.name}
							/>
							<ReportedCommentPanel
								number={res.data.ticket.number}
								refType={res.data.ticket.ref?.type}
								status={res.data.ticket.status}
							/>
						</>
					)}
					{res.data.ticket.github ? (
						<TicketGithubPanel
							github={res.data.ticket.github}
							number={res.data.ticket.number}
						/>
					) : null}
					<TicketThreadView thread={res.data} />
					<div className="mt-6">
						<TicketReplyBox
							mode="staff"
							number={res.data.ticket.number}
							status={res.data.ticket.status}
						/>
					</div>
				</>
			) : (
				<StaffDenied status={res.status} />
			)}
		</PageContainer>
	);
}
