import { brandProduct, productHref } from "@spunto/brand-kit/products"
import {
  AccessBadge,
  Band,
  ChatThread,
  Compare,
  CopyCommand,
  Cta,
  CtaBand,
  Emphasis,
  Faq,
  FeatureGrid,
  Hero,
  SectionHeading,
  cn,
} from "@spunto/design-system/marketing"
import { Diorama } from "../components/Diorama"
import { HARNESS_NAMES, HOME, type Action, type Harness, type L } from "../home/copy"
import { fact } from "../home/facts"
import { lhref, type Locale } from "../lib/i18n"
import { pageHref } from "../lib/links"

// The home page (/ and /fr/), composed of the blocks of `@spunto/design-system/marketing`. Its words are in
// ../home/copy.ts (both languages), its figures in ../home/facts.ts (each with its source): change them there.
// A server component: the only client islands are the hero's 3D diorama, the copy button of the command, the theme
// toggle and the header's scroll behaviour.

export function HomePage({ locale }: { locale: Locale }) {
  const t = (l: L) => l[locale]
  // An internal link takes `/fr` in French and the trailing `/` of the site's pages (`/docs/x` → `/fr/docs/x/`).
  const href = (h: string) => (h.startsWith("/") ? pageHref(lhref(locale, h)) : h)
  const actions = (list: Action[]) =>
    list.map((a, i) => (
      <Cta key={i} href={href(a.href)} variant={a.variant ?? "primary"} size="lg">
        {t(a.label)}
      </Cta>
    ))
  const { hero, why, ways, run, vs, faq, family, end } = HOME

  return (
    <main>
      <Hero
        layout="split"
        surface="field"
        kicker={t(hero.kicker)}
        title={t(hero.title)}
        lede={t(hero.lede)}
        actions={actions(hero.actions)}
        visual={<Diorama locale={locale} />}
      />

      <Band surface="paper" id="why">
        <SectionHeading title={t(why.title)} lede={t(why.lede)} />
        {/* The badges hang a little askew, as on a desk — straight on a phone. */}
        <div className="mt-14 grid justify-items-center gap-6 md:grid-cols-3 md:items-start">
          {why.badges.map((b, i) => (
            <AccessBadge
              key={i}
              // a value wraps instead of being cut: the badge says what it may touch, whole
              className={cn("max-w-[21rem] [&_dd]:whitespace-normal [&_dd]:[overflow-wrap:anywhere]", ["md:-rotate-2", "md:translate-y-3 md:rotate-1", "md:-rotate-1"][i % 3])}
              role={
                <>
                  {HARNESS_NAMES[b.harness]}
                  {b.model && <span className="ml-2 normal-case tracking-normal text-surface-muted">{b.model}</span>}
                </>
              }
              name={t(b.role)}
              mark={<HarnessMark harness={b.harness} />}
              rows={b.rows.map((r) => ({ label: t(r.label), value: r.value, denied: r.denied }))}
              footer={
                b.port ? (
                  <span className="flex items-center gap-2">
                    <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500 ring-[3px] ring-emerald-500/20" />:{b.port} → {t(why.portLabel)}
                  </span>
                ) : (
                  t(why.noPort)
                )
              }
            />
          ))}
        </div>
        <FeatureGrid
          className="mt-16 border-t border-surface-line pt-10"
          columns={3}
          items={why.points.map((p) => ({ title: t(p.title), text: t(p.text) }))}
        />
      </Band>

      <Band surface="field" id="ways" backdrop="dots" backdropOrigin="top-right">
        <SectionHeading title={t(ways.title)} lede={t(ways.lede)} className="mb-12" />
        <FeatureGrid
          variant="card"
          columns={3}
          items={[
            {
              kicker: t(ways.agents.kicker),
              title: t(ways.agents.title),
              text: t(ways.agents.text),
              visual: (
                <ChatThread
                  size="sm"
                  className="min-h-28 justify-center"
                  messages={ways.agents.chat.map((m) => ({ from: m.from, text: <Emphasis text={t(m.text)} /> }))}
                />
              ),
            },
            { kicker: t(ways.ide.kicker), title: t(ways.ide.title), text: t(ways.ide.text), visual: <Prompt command={ways.ide.code} /> },
            {
              kicker: t(ways.terminal.kicker),
              title: t(ways.terminal.title),
              text: t(ways.terminal.text),
              visual: <Prompt command={ways.terminal.code} />,
            },
          ]}
        />
      </Band>

      <Band surface="paper" id="run">
        <div className="grid items-center gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
          <SectionHeading title={t(run.title)} lede={t(run.lede)} />
          <CopyCommand tone="day" command={run.command} caption="" note={t(run.caption)} copyLabel={t(run.copyLabel)} accent="var(--signal)" className="min-w-0" />
        </div>
      </Band>

      <Band surface="field" id="vs">
        <SectionHeading title={t(vs.title)} lede={t(vs.lede)} className="mb-10" />
        <Compare
          them={t(vs.them)}
          us={t(vs.us)}
          rows={vs.rows.map((r) => ({ label: t(r.label), them: t(r.them), us: t(r.us) }))}
          source={vs.source}
        />
      </Band>

      <Band surface="paper" id="fine-print">
        <Faq title={t(faq.title)} openFirst items={faq.items.map((f) => ({ q: t(f.q), a: t(f.a) }))} />
      </Band>

      <Band surface="field" id="family">
        <SectionHeading title={t(family.title)} lede={t(family.lede)} className="mb-12" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {family.products.map((id) => {
            const p = brandProduct(id)
            // A product's own site, in the page's language.
            const link = productHref(p.id, locale, p.href.startsWith("/") ? p.href : "/")
            return (
              <a
                key={id}
                href={link}
                data-product={p.paint}
                data-surface="field"
                className="group flex min-h-52 flex-col rounded-[calc(var(--radius)*1.5)] border border-surface-line bg-surface p-5 text-surface-foreground transition-transform hover:-translate-y-0.5"
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-surface-muted">{p[locale].kind}</span>
                  <span aria-hidden className="flex h-4 shrink-0 overflow-hidden rounded-[2px] border border-white/20">
                    <span className="w-4 bg-field" />
                    <span className="w-4 bg-signal" />
                  </span>
                </span>
                <span className="mt-7 font-display text-2xl leading-tight">{p.name}</span>
                <span className="mt-2 flex-1 text-[15px] leading-snug text-surface-muted">{p[locale].promise}</span>
                <span className="mt-4 text-[13px] font-semibold text-surface-accent">{t(family.more)}</span>
              </a>
            )
          })}
        </div>
      </Band>

      <CtaBand
        id="end"
        title={t(end.title)}
        lede={end.facts.map((id) => fact(id).value[locale]).join(" · ")}
        actions={actions(end.actions)}
      />
    </main>
  )
}

/** A command as it is typed, on the code surface. */
function Prompt({ command }: { command: string }) {
  return (
    <pre translate="no" className="night-scroll flex min-h-28 items-center overflow-x-auto rounded-[calc(var(--radius)*1.5)] bg-code-surface px-4 font-mono text-[12.5px] text-stone-200">
      <span className="select-none text-[color:var(--signal)]">$&nbsp;</span>
      {command}
    </pre>
  )
}

// The harnesses' marks, on a white disc in their own colour: Claude and Mistral from Simple Icons (CC0 1.0, v16.36.0,
// as the brand kit draws them), Codex has none — a monogram.
const MARKS: Partial<Record<Harness, { d: string; color: string }>> = {
  claude: {
    color: "#D97757",
    d: "m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z",
  },
  mistral: {
    color: "#FA520F",
    d: "M17.143 3.429v3.428h-3.429v3.429h-3.428V6.857H6.857V3.43H3.43v13.714H0v3.428h10.286v-3.428H6.857v-3.429h3.429v3.429h3.429v-3.429h3.428v3.429h-3.428v3.428H24v-3.428h-3.43V3.429z",
  },
}

function HarnessMark({ harness }: { harness: Harness }) {
  const mark = MARKS[harness]
  return (
    <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-md">
      {mark ? (
        <svg viewBox="0 0 24 24" className="h-[22px]! w-[22px]!" fill={mark.color}>
          <path d={mark.d} />
        </svg>
      ) : (
        <span className="font-mono text-sm font-bold text-stone-900">Cx</span>
      )}
    </span>
  )
}
