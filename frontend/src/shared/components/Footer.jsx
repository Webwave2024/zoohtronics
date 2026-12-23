import { ArrowRight, ArrowUpRight, Mail, MapPin, Phone } from "lucide-react";
import Brand from "./Brand";
import { Link } from "react-router-dom";

const currentYear = new Date().getFullYear();

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer__main">
        <div className="site-footer__brand">
          <Brand footer />
          <span className="site-footer__eyebrow">QUALITY-CHECKED REFURBISHED TECH</span>
          <p className="typography-body">Better tech, with a little more life in it.</p>
        </div>
        <nav className="site-footer__links" aria-label="Footer navigation">
          <div>
            <strong className="typography-strong">Explore</strong>
            <a href="/products">Shop all laptops <ArrowRight size={13} /></a>
            <a href="/#our-promise">Why refurbished</a>
            <Link to="/policies/refurbished-products">Refurbished product policy</Link>
          </div>
          <div>
            <strong className="typography-strong">Help</strong>
            <a href="/#home-faq-title">Frequently asked questions</a>
            <Link to="/contact">Contact us</Link>
          </div>
        </nav>
        <div className="site-footer__contact">
          <span>Have a question?</span>
          <a href="mailto:zohaantronics@gmail.com"><Mail size={16} /> zohaantronics@gmail.com <ArrowUpRight size={14} /></a>
          <a href="tel:+919324816132"><Phone size={16} /> 93248 16132</a>
          <p className="site-footer__address typography-body"><MapPin size={16} /> <span>Shop No. 9, Ground Floor, Mahatma Gandhi Market, Near Ambaji Medical, Kausa, Thane, Maharashtra - 400612</span></p>
        </div>
      </div>
      <div className="site-footer__bottom">
        <span>
  © {currentYear} Zohntronics. All Rights Reserved. | Developed by{" "}
  <a href="https://webwavebusiness.com" target="_blank" rel="noopener noreferrer">
    Webwave Business Pvt. Ltd.
  </a>
</span>
        <span>Thoughtfully renewed. Ready for what’s next.</span>
      </div>
    </footer>
  );
}
