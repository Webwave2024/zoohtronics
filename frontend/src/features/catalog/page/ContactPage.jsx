import { useState } from "react";
import { ArrowRight, Mail, MapPin, Phone } from "lucide-react";
import { apiRequest } from "../../../shared/api/client";

const initialForm = {
  name: "",
  email: "",
  phone: "",
  subject: "",
  message: "",
  website: "",
};

export default function ContactPage() {
  const [form, setForm] = useState(initialForm);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    if (status !== "submitting") setStatus("idle");
    if (error) setError("");
  }

  async function submitInquiry(event) {
    event.preventDefault();
    setStatus("submitting");
    setError("");

    try {
      await apiRequest("/inquiries", {
        method: "POST",
        body: {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
          subject: form.subject.trim(),
          message: form.message.trim(),
          website: form.website,
        },
      });
      setForm(initialForm);
      setStatus("success");
    } catch (requestError) {
      setError(requestError?.message || "Could not send your inquiry.");
      setStatus("error");
    }
  }

  return (
    <main className="contact-page layout-main">
      <section className="contact-page__intro">
        <p className="eyebrow typography-body">CONTACT ZOHNTRONICS</p>
        <h1 className="typography-h1">How can we help?</h1>
        <p className="typography-body">Questions about a laptop, an order, or refurbished products? Send us a message and our team will get back to you.</p>
      </section>

      <div className="contact-page__layout">
        <aside className="contact-details" aria-label="Contact information">
          <div className="contact-details__heading">
            <p className="eyebrow typography-body">GET IN TOUCH</p>
            <h2 className="typography-h2">We’re here to help.</h2>
          </div>

          <a href="mailto:zohaantronics@gmail.com">
            <span><Mail size={18} /></span>
            <div><small className="typography-small">Email</small><strong className="typography-strong">zohaantronics@gmail.com</strong></div>
          </a>
          <a href="tel:+919324816132">
            <span><Phone size={18} /></span>
            <div><small className="typography-small">Phone</small><strong className="typography-strong">93248 16132</strong></div>
          </a>
          <div className="contact-details__address">
            <span><MapPin size={18} /></span>
            <div>
              <small className="typography-small">Visit us</small>
              <strong className="typography-strong">Shop No. 9, Ground Floor, Mahatma Gandhi Market, Near Ambaji Medical, Kausa, Thane, Maharashtra - 400612</strong>
            </div>
          </div>
        </aside>

        <section className="contact-form-card">
          <div className="contact-form-card__heading">
            <p className="eyebrow typography-body">SEND A MESSAGE</p>
            <h2 className="typography-h2">Tell us what you need.</h2>
          </div>

          {status === "success" && (
            <p className="contact-form__notice contact-form__notice--success typography-body" role="status">
              Your inquiry was sent successfully. We’ll be in touch soon.
            </p>
          )}
          {status === "error" && (
            <p className="contact-form__notice contact-form__notice--error typography-body" role="alert">
              {error}
            </p>
          )}

          <form className="contact-form" onSubmit={submitInquiry}>
            <div className="contact-form__row">
              <label className="typography-label">
                <span>Name</span>
                <input
                  name="name"
                  autoComplete="name"
                  maxLength={100}
                  required
                  value={form.name}
                  onChange={updateField}
                 className="typography-field"/>
              </label>
              <label className="typography-label">
                <span>Email</span>
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  value={form.email}
                  onChange={updateField}
                 className="typography-field"/>
              </label>
            </div>

            <div className="contact-form__row">
              <label className="typography-label">
                <span>Phone <small className="typography-small">(optional)</small></span>
                <input
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  maxLength={30}
                  value={form.phone}
                  onChange={updateField}
                 className="typography-field"/>
              </label>
              <label className="typography-label">
                <span>Subject</span>
                <input
                  name="subject"
                  minLength={3}
                  maxLength={160}
                  required
                  value={form.subject}
                  onChange={updateField}
                  placeholder="What can we help with?"
                 className="typography-field"/>
              </label>
            </div>

            <label className="typography-label">
              <span>Message</span>
              <textarea
                name="message"
                minLength={10}
                maxLength={5000}
                rows={6}
                required
                value={form.message}
                onChange={updateField}
                placeholder="Add any product, order, or support details..."
               className="typography-field"/>
            </label>

            <label className="contact-form__honeypot typography-label" aria-hidden="true">
              Website
              <input
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={form.website}
                onChange={updateField}
               className="typography-field"/>
            </label>

            <button className="button button--primary contact-form__submit typography-button" type="submit" disabled={status === "submitting"}>
              {status === "submitting" ? "Sending..." : "Send inquiry"}
              <ArrowRight size={16} />
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
