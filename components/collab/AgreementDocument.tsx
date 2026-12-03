import { BadgeCheck, CalendarDays, Clapperboard, Disc3, FileText, Music2, PenLine, Radio, UserRound, Wallet, type LucideIcon } from "lucide-react";
import { agreementPresentation, productionTooltipText, type AgreementType } from "@/lib/collaborationAgreements";
import AgreementTooltip from "@/components/collab/AgreementTooltip";

type Props = { type: AgreementType; terms: Record<string, any>; songTitle: string; version: number; agreementId: string; signedAt?: string | null; collaboratorSignature?: string | null; adminSignedAt?: string | null; adminSignature?: string | null; preview?: boolean };
const icons: Record<string, LucideIcon> = { wallet: Wallet, disc: Disc3, pen: PenLine, clapperboard: Clapperboard };
const rowIcons: LucideIcon[] = [UserRound, Music2, Disc3, Radio, Music2, Clapperboard];
const text = (value: unknown, fallback: string) => typeof value === "string" && value.trim() ? value.trim() : fallback;

function Heading({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) { return <h2 className="flex items-center gap-2 text-base font-bold"><Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-[#FD52AF]"/>{children}</h2>; }
function Signature({ name, artistName, signature, signedAt, signatureImage = false }: { name: string; artistName: string; signature?: string | null; signedAt?: string | null; signatureImage?: boolean }) {
  return <div className="rounded-lg bg-white/[.025] p-4"><p className="text-[10px] font-semibold uppercase tracking-wide text-white/45">Signature</p><div className="mt-1 flex h-28 items-end border-b border-white/30 pb-1">{signatureImage ? <img src="/elements/PINK%20SIGNATURE.png" alt="CHXNDLER signature" className="h-28 w-72 object-contain object-left"/> : <span className="font-[cursive] text-3xl italic leading-none text-[#FD52AF]">{signature || ""}</span>}</div><p className="mt-2 text-sm font-semibold text-white">Legal name: {name}</p><p className="text-xs text-white/55">Artist name: {artistName}</p><p className="mt-1 text-xs text-white/50">Signature date: {signedAt ? new Date(signedAt).toLocaleDateString() : "________________"}</p></div>;
}

export default function AgreementDocument({ type, terms, songTitle, version, signedAt, collaboratorSignature, adminSignedAt, preview = false }: Props) {
  const view = agreementPresentation(type, { ...terms, song_title: terms.song_title || songTitle });
  const issueDate = terms.agreement_issue_date ? new Date(`${terms.agreement_issue_date}T00:00:00`).toLocaleDateString() : "Pending";
  const collaborator = text(terms.collaborator_artist_name, text(terms.collaborator_legal_name, "Collaborator"));
  const arrangement = view.arrangements;
  return <article className="mx-auto w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-[#101014] text-white">
    <header className="border-b border-white/10 px-5 py-6 sm:px-10 sm:py-8"><div className="flex items-start justify-between gap-4"><img src="/elements/logo.webp" alt="CHXNDLER" className="h-9 w-28 object-contain object-left"/>{preview && <span className="rounded-full border border-[#FD52AF]/35 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#ff9bcd]">{terms.agreement_status === "draft" || !terms.agreement_status ? "Draft preview" : "Preview"}</span>}</div><p className="mt-5 text-[10px] font-bold uppercase tracking-[.2em] text-[#FD52AF]">Collaboration Agreement</p><p className="mt-2 text-base font-semibold text-white/75">CHXNDLER × {collaborator}</p><h1 style={{ color: "#FD52AF" }} className="mt-2 text-3xl font-black leading-tight tracking-tight sm:text-4xl">{view.song}</h1><div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/55"><span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5"/>Issue date · {issueDate}</span><span className="inline-flex items-center gap-1.5"><FileText className="h-3.5 w-3.5"/>Agreement version · {version || "Draft"}</span></div></header>
    <div className="space-y-7 px-4 py-5 text-[15px] sm:px-10 sm:py-8">
      <section><Heading icon={UserRound}>Your Contribution</Heading><div className="mt-3"><p className="font-semibold text-white">{view.role}</p><p className="mt-1 whitespace-pre-line leading-6 text-white/75">{view.deliverables}</p></div></section>
      <section>
        <Heading icon={Wallet}>Your Compensation &amp; Rights</Heading>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {view.compensation.map((item: any) => {
            const Icon = icons[item.icon] || Wallet;
            return <div key={item.label} className="relative flex min-h-32 flex-col items-center justify-center rounded-xl border border-white/10 bg-[#151519] px-3 py-4 text-center"><Icon aria-hidden="true" className="mb-2 h-7 w-7 text-[#FD52AF]"/><p className="text-xl font-black leading-tight text-white sm:text-2xl">{item.value}</p><p className="mt-1 text-xs font-semibold text-white/65">{item.label}</p>{preview && <span className="absolute right-2 top-2"><AgreementTooltip label={item.label} text={item.help}/></span>}</div>;
          })}
        </div>
        {view.usesV7Template && <div className="mt-5 border-t border-white/[.08] pt-4">
          <h3 className="text-sm font-bold text-white">Agreed Splits</h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <h4 className="text-xs font-bold text-white">Recording royalty splits</h4>
              <div className="mt-2 space-y-1">{view.masterSplitRows.map((row: any, index: number) => <div key={`${row.name}-${index}`} className="flex justify-between gap-4 border-b border-white/[.06] py-1.5 text-xs"><span className="text-white/65">{row.name}</span><span className="font-semibold text-white">{row.share}</span></div>)}</div>
            </div>
            <div>
              <h4 className="text-xs font-bold text-white">Songwriting ownership</h4>
              <div className="mt-2 space-y-1">{view.writerSplitRows.map((row: any, index: number) => <div key={`${row.legalName}-${index}`} className="flex justify-between gap-4 border-b border-white/[.06] py-1.5 text-xs"><span className="text-white/65">{row.name}</span><span className="font-semibold text-white">{row.share}</span></div>)}{!view.writerSplitRows.length && <p className="text-xs text-white/45">Pending confirmation</p>}</div>
            </div>
          </div>
        </div>}
        {view.paymentDueDate && <p className="mt-3 text-xs text-white/60">Payment due date · {view.paymentDueDate}</p>}
      </section>
      <section><Heading icon={Radio}>Production &amp; Release</Heading><div className="mt-2">{view.productionRows.map((row: any[], index: number) => { const Icon = rowIcons[index] || Music2; const help = productionTooltipText[row[0]]; return <div key={row[0]} className="flex items-center gap-3 border-b border-white/[.07] py-2.5 last:border-0"><Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-[#FD52AF]"/><span className="min-w-0 flex-1 text-sm text-white/60">{row[0]}{help && <AgreementTooltip label={row[0]} text={help}/>}</span><span className="max-w-[62%] text-right text-sm font-semibold leading-5 text-white">{row[1]}</span></div>; })}</div></section>
      <section><Heading icon={CalendarDays}>Collaboration Arrangements</Heading><div className="mt-2">{arrangement.map((row: any[]) => <div key={row[0]} className="flex items-start justify-between gap-4 border-b border-white/[.07] py-2.5 last:border-0"><span className="text-sm text-white/60">{row[0]}{row[0] === "Target Release Date" && <AgreementTooltip label="Target release date" text="The anticipated release date, which may change based on production and release schedules."/>}{row[0] === "Music Video Participation" && <AgreementTooltip label="Music video participation" text="Indicates interest in appearing in the music video. Filming details will be agreed upon separately."/>}</span><span className="max-w-[62%] text-right text-sm font-medium leading-5 text-white">{row[1]}</span></div>)}</div></section>
      <section><Heading icon={BadgeCheck}>Agreement Terms</Heading>{view.legalPreamble && <p className="mt-3 text-[15px] leading-7 text-white/75">{view.legalPreamble}</p>}<div className="mt-4 space-y-5">{view.legalSections.map((section: any) => <section key={section.title} className="border-t border-white/[.08] pt-4 first:border-0 first:pt-0"><h3 className="text-sm font-bold text-white">{section.title}</h3><p className="mt-2 whitespace-pre-line text-[15px] leading-7 text-white/75">{section.body}</p></section>)}</div></section>
      <section className="border-t border-white/10 pt-5"><Heading icon={PenLine}>Signatures</Heading><div className="mt-4 grid gap-3 sm:grid-cols-2"><Signature name={text(terms.admin_legal_name, "Chandler Pierce")} artistName="CHXNDLER" signedAt={adminSignedAt} signatureImage={!!adminSignedAt}/><Signature name={text(terms.collaborator_printed_name || terms.collaborator_legal_name, "Collaborator")} artistName={collaborator} signature={collaboratorSignature} signedAt={signedAt}/></div></section>
    </div>
  </article>;
}
