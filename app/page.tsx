import Link from 'next/link';
import { ArrowRight, Search, PenTool, Layers } from 'lucide-react';
import { SiteHeader, SiteFooter } from '@/components/site-chrome';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const services = [
  {
    icon: PenTool,
    title: 'Embroidery Digitizing',
    description:
      'Turn your artwork into production-ready embroidery files in every machine format — DST, PES, EXP, JEF and more.',
    href: '/order/embroidery',
    cta: 'Start Order',
  },
  {
    icon: Layers,
    title: 'Vector Tracing & Artwork',
    description:
      'Get crisp, scalable vector artwork from any image or rough sketch — perfect for printing, cutting, and engraving.',
    href: '/order/vector',
    cta: 'Start Order',
  },
];

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader />

      <main className="flex-1">
        <section className="mx-auto w-full max-w-5xl px-4 pb-4 pt-14 text-center sm:px-6 sm:pt-20">
          <span className="inline-flex items-center rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1 text-xs font-medium text-brand-800">
            Professional digitizing, human-checked quality
          </span>
          <h1 className="mx-auto mt-5 max-w-2xl text-4xl font-bold leading-[120%] tracking-tight text-brand-900 sm:text-5xl">
            Flawless embroidery files &amp; vector artwork, on demand
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Submit your design in minutes, get a quote by email, and track your order until
            it&apos;s delivered — all in one place.
          </p>
          <div className="mt-8">
            <Link href="/track">
              <Button
                size="lg"
                className="h-12 rounded-xl bg-brand-800 px-8 text-base font-medium shadow-md transition hover:bg-brand-700 hover:shadow-lg"
              >
                <Search className="mr-2 h-4 w-4" />
                Track My Order
              </Button>
            </Link>
          </div>
        </section>

        <section className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-14 sm:px-6 md:grid-cols-2">
          {services.map((service) => (
            <Card
              key={service.title}
              className="group relative overflow-hidden border-brand-900/10 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
            >
              <CardContent className="flex h-full flex-col p-8">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 ring-1 ring-brand-100 transition-colors group-hover:bg-brand-800 group-hover:text-white">
                  <service.icon className="h-6 w-6" />
                </span>
                <h2 className="mt-5 text-xl font-semibold tracking-tight text-brand-900">
                  {service.title}
                </h2>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">
                  {service.description}
                </p>
                <Link href={service.href} className="mt-6">
                  <Button className="w-full rounded-xl bg-brand-800 transition group-hover:bg-brand-700 sm:w-auto">
                    {service.cta}
                    <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="border-t border-brand-900/10 bg-white">
          <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-12 text-center sm:grid-cols-3 sm:px-6">
            {[
              ['1', 'Submit your design', 'Upload your artwork and pick your formats.'],
              ['2', 'Receive a quote', 'We review it and email you a price the same day.'],
              ['3', 'Track & download', 'Pay securely and download the finished files.'],
            ].map(([step, title, body]) => (
              <div key={step} className="flex flex-col items-center">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-800 text-sm font-semibold text-white">
                  {step}
                </span>
                <h3 className="mt-3 text-sm font-semibold text-brand-900">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
