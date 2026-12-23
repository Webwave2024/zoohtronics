import { Link } from "react-router-dom";
import { ArrowLeft, BadgeCheck, BatteryCharging, Box, ShieldCheck } from "lucide-react";

const policySections = [
  {
    letter: "A",
    title: "Inspection & Quality Grading",
    icon: BadgeCheck,
    paragraphs: [
      "All devices sold under Zohaantronics Renewed are inspected, cleaned, and tested by authorized professionals to ensure proper working condition.",
      "Products may be classified under different cosmetic grades, such as A+ Condition, depending on their actual condition.",
    ],
  },
  {
    letter: "B",
    title: "Cosmetic Condition & Packaging",
    icon: Box,
    bullets: [
      "Refurbished devices may have minor surface scratches or cosmetic blemishes.",
      "Such marks generally do not affect the device's functionality.",
      "Products may be shipped in generic brown or white packaging instead of original brand packaging.",
    ],
  },
  {
    letter: "C",
    title: "Accessories & Battery Condition",
    icon: BatteryCharging,
    bullets: [
      "Compatible non-original chargers and cables may be provided instead of original brand accessories.",
      "Batteries are tested to ensure they hold a functional charge.",
      "Battery performance and backup may differ from that of a brand-new device.",
    ],
  },
  {
    letter: "D",
    title: "Seller Warranty vs. Manufacturer Warranty",
    icon: ShieldCheck,
    bullets: [
      "Refurbished laptops may not carry the original manufacturer's warranty.",
      "Warranty coverage will be provided according to the specific warranty terms mentioned on the Zohaantronics product page.",
      "Customers should check the applicable warranty details before purchasing.",
    ],
  },
];

export default function RefurbishedPolicyPage() {
  return (
    <main className="policy-page layout-main">
      <div className="policy-page__intro">
        <Link className="policy-page__back" to="/products"><ArrowLeft size={16} /> Shop laptops</Link>
        <p className="eyebrow typography-body">ZOHAANTRONICS RENEWED</p>
        <h1 className="typography-h1">Refurbished Product Policy</h1>
        <p className="typography-body">What to expect from our renewed devices, including inspection, cosmetic condition, accessories, batteries, and warranty coverage.</p>
      </div>
      <div className="policy-page__sections">
        {policySections.map(({ letter, title, icon: Icon, paragraphs, bullets }) => (
          <section className="policy-card" key={letter}>
            <div className="policy-card__icon"><Icon size={21} /></div>
            <div className="policy-card__content">
              <p className="policy-card__eyebrow typography-body">POLICY {letter}</p>
              <h2 className="typography-h2">{title}</h2>
              {paragraphs?.map((paragraph) => <p key={paragraph} className="typography-body">{paragraph}</p>)}
              {bullets && <ul>{bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
