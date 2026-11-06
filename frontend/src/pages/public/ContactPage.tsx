/**
 * ContactPage component - Contact page for PulseDesk.
 * 
 * Professional contact form with direct communication channels:
 * - Direct Email (alemugetu78@gmail.com)
 * - Direct Phone (0984948785 / +251 984 948 785)
 * - Telegram (@alexye21liji)
 * - WhatsApp (+251 984 948 785)
 * - Interactive contact form with validation
 * - 12px radius, 0.5px borders, shadow-none design system styling
 */

import { useEffect, useState, type FormEvent } from 'react';
import {
  Send,
  CheckCircle,
  User,
  Mail,
  Tag,
  MessageSquare,
  Phone,
  Clock,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react';
import { CONTACT_CONTENT } from '../../features/public/content';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

interface ContactForm {
  name: string;
  email: string;
  subject: string;
  message: string;
}

interface FormErrors {
  name?: string;
  email?: string;
  subject?: string;
  message?: string;
}

function TelegramIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.52 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z" />
    </svg>
  );
}

function WhatsAppIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0012.04 2zm0 18.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.163 8.163 0 01-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 012.41 5.83c.02 4.54-3.68 8.23-8.22 8.23zm4.52-6.16c-.25-.12-1.47-.72-1.7-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43s-.56-1.34-.76-1.84c-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.87.85-.87 2.07s.89 2.4 1.01 2.56c.12.17 1.75 2.68 4.24 3.76.59.26 1.06.41 1.42.53.6.19 1.14.16 1.57.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.14-1.18-.06-.12-.22-.19-.47-.31z" />
    </svg>
  );
}

export function ContactPage() {
  useEffect(() => {
    document.title = 'Contact — PulseDesk';
  }, []);

  const [formData, setFormData] = useState<ContactForm>({
    name: '',
    email: '',
    subject: '',
    message: '',
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (key: string, text: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey(null);
    }, 2000);
  };

  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = 'Name is required';
    }

    if (!formData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    if (!formData.subject.trim()) {
      newErrors.subject = 'Subject is required';
    }

    if (!formData.message.trim()) {
      newErrors.message = 'Message is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setSubmitStatus('submitting');

    setTimeout(() => {
      setSubmitStatus('success');
      setFormData({ name: '', email: '', subject: '', message: '' });
    }, 1000);
  };

  const handleChange = (field: keyof ContactForm, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }));
    }
  };

  return (
    <div className="py-16 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="text-center sm:text-left">
          <h1 className="text-4xl font-bold tracking-tight text-foreground">
            {CONTACT_CONTENT.title}
          </h1>
          <p className="mt-3 text-lg text-muted-foreground">
            {CONTACT_CONTENT.subtitle}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* Direct Contact Channels Column */}
          <div className="lg:col-span-5 space-y-4">
            <Card className="p-6 rounded-[12px] border-[0.5px] border-border bg-card shadow-none space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-foreground">
                  Get in Touch Directly
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Connect via email, phone, WhatsApp, or Telegram for inquiries, incident support, or partnerships.
                </p>
              </div>

              <div className="space-y-3">
                {/* Email Channel */}
                <a
                  href="mailto:alemugetu78@gmail.com"
                  className="group flex items-start gap-3 p-3.5 rounded-[12px] border-[0.5px] border-border bg-card shadow-none hover:border-foreground/40 hover:bg-muted/20 transition-all text-left focus:outline-none focus:ring-2 focus:ring-ring"
                  aria-label="Send email to alemugetu78@gmail.com"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary border-[0.5px] border-primary/20 group-hover:scale-105 transition-transform">
                    <Mail className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-medium text-muted-foreground">Email</span>
                      <button
                        type="button"
                        onClick={(e) => handleCopy('email', 'alemugetu78@gmail.com', e)}
                        className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1 p-0.5"
                        title="Copy email address"
                      >
                        {copiedKey === 'email' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <p className="text-sm font-semibold text-foreground truncate mt-0.5 group-hover:text-primary transition-colors">
                      alemugetu78@gmail.com
                    </p>
                    <span className="text-[11px] text-muted-foreground/80 block mt-0.5">
                      Direct response within 24 hours
                    </span>
                  </div>
                </a>

                {/* Phone Call Channel */}
                <a
                  href="tel:+251984948785"
                  className="group flex items-start gap-3 p-3.5 rounded-[12px] border-[0.5px] border-border bg-card shadow-none hover:border-foreground/40 hover:bg-muted/20 transition-all text-left focus:outline-none focus:ring-2 focus:ring-ring"
                  aria-label="Call 0984948785"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-[0.5px] border-emerald-500/20 group-hover:scale-105 transition-transform">
                    <Phone className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-medium text-muted-foreground">Phone</span>
                      <button
                        type="button"
                        onClick={(e) => handleCopy('phone', '0984948785', e)}
                        className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1 p-0.5"
                        title="Copy phone number"
                      >
                        {copiedKey === 'phone' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <p className="text-sm font-semibold text-foreground truncate mt-0.5 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                      0984948785
                    </p>
                    <span className="text-[11px] text-muted-foreground/80 block mt-0.5">
                      +251 984 948 785 (Direct Line)
                    </span>
                  </div>
                </a>

                {/* WhatsApp Channel */}
                <a
                  href="https://wa.me/251984948785?text=Hello%20Alemu,%20I'm%20contacting%20you%20regarding%20PulseDesk"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start gap-3 p-3.5 rounded-[12px] border-[0.5px] border-border bg-card shadow-none hover:border-emerald-500/50 hover:bg-emerald-500/5 transition-all text-left focus:outline-none focus:ring-2 focus:ring-ring"
                  aria-label="Chat on WhatsApp +251 984 948 785"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-[0.5px] border-emerald-500/25 group-hover:scale-105 transition-transform">
                    <WhatsAppIcon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-medium text-muted-foreground">WhatsApp</span>
                      <ExternalLink className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground transition-colors" />
                    </div>
                    <p className="text-sm font-semibold text-foreground truncate mt-0.5 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                      +251 984 948 785
                    </p>
                    <span className="text-[11px] text-muted-foreground/80 block mt-0.5">
                      Fast messaging &amp; chat on WhatsApp
                    </span>
                  </div>
                </a>

                {/* Telegram Channel */}
                <a
                  href="https://t.me/alexye21liji"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start gap-3 p-3.5 rounded-[12px] border-[0.5px] border-border bg-card shadow-none hover:border-sky-500/50 hover:bg-sky-500/5 transition-all text-left focus:outline-none focus:ring-2 focus:ring-ring"
                  aria-label="Open Telegram @alexye21liji"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-500 border-[0.5px] border-sky-500/25 group-hover:scale-105 transition-transform">
                    <TelegramIcon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-medium text-muted-foreground">Telegram</span>
                      <ExternalLink className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground transition-colors" />
                    </div>
                    <p className="text-sm font-semibold text-foreground truncate mt-0.5 group-hover:text-sky-500 transition-colors">
                      @alexye21liji
                    </p>
                    <span className="text-[11px] text-muted-foreground/80 block mt-0.5">
                      t.me/alexye21liji (Instant Developer Support)
                    </span>
                  </div>
                </a>
              </div>

              {/* Operational Guarantee Note */}
              <div className="p-3 rounded-[12px] border-[0.5px] border-border bg-muted/20 text-xs text-muted-foreground space-y-1">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <Clock className="w-3.5 h-3.5 text-primary" />
                  <span>Availability &amp; SLA</span>
                </div>
                <p className="leading-relaxed">
                  Channels are monitored continuously. For incident escalations, questions, or product demos, reach out directly.
                </p>
              </div>
            </Card>
          </div>

          {/* Contact Form Column */}
          <div className="lg:col-span-7">
            <Card className="p-6 rounded-[12px] border-[0.5px] border-border bg-card shadow-none">
              <h2 className="text-lg font-semibold text-foreground mb-4">
                Send a Message
              </h2>
              {submitStatus === 'success' ? (
                <div className="text-center py-8">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/30">
                    <CheckCircle className="h-6 w-6 text-green-600 dark:text-green-400" aria-hidden="true" />
                  </div>
                  <p className="mt-4 text-base font-medium text-foreground">
                    {CONTACT_CONTENT.form.success}
                  </p>
                  <Button
                    className="mt-6"
                    onClick={() => setSubmitStatus('idle')}
                  >
                    Send Another Message
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                  <div>
                    <label htmlFor="name" className="block text-sm font-medium text-foreground">
                      {CONTACT_CONTENT.form.name}
                    </label>
                    <div className="relative mt-1">
                      <User className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                      <input
                        id="name"
                        type="text"
                        value={formData.name}
                        onChange={(e) => handleChange('name', e.target.value)}
                        placeholder="Your full name"
                        className="w-full rounded-[10px] border border-input bg-surface-input/60 py-2.5 pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground caret-primary focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                        aria-describedby={errors.name ? 'name-error' : undefined}
                        aria-invalid={Boolean(errors.name)}
                        autoFocus
                      />
                    </div>
                    {errors.name && (
                      <p id="name-error" className="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">
                        {errors.name}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="email" className="block text-sm font-medium text-foreground">
                      {CONTACT_CONTENT.form.email}
                    </label>
                    <div className="relative mt-1">
                      <Mail className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                      <input
                        id="email"
                        type="email"
                        value={formData.email}
                        onChange={(e) => handleChange('email', e.target.value)}
                        placeholder="your@email.com"
                        className="w-full rounded-[10px] border border-input bg-surface-input/60 py-2.5 pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground caret-primary focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                        aria-describedby={errors.email ? 'email-error' : undefined}
                        aria-invalid={Boolean(errors.email)}
                      />
                    </div>
                    {errors.email && (
                      <p id="email-error" className="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">
                        {errors.email}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="subject" className="block text-sm font-medium text-foreground">
                      {CONTACT_CONTENT.form.subject}
                    </label>
                    <div className="relative mt-1">
                      <Tag className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                      <input
                        id="subject"
                        type="text"
                        value={formData.subject}
                        onChange={(e) => handleChange('subject', e.target.value)}
                        placeholder="How can we help?"
                        className="w-full rounded-[10px] border border-input bg-surface-input/60 py-2.5 pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground caret-primary focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                        aria-describedby={errors.subject ? 'subject-error' : undefined}
                        aria-invalid={Boolean(errors.subject)}
                      />
                    </div>
                    {errors.subject && (
                      <p id="subject-error" className="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">
                        {errors.subject}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="message" className="block text-sm font-medium text-foreground">
                      {CONTACT_CONTENT.form.message}
                    </label>
                    <div className="relative mt-1">
                      <MessageSquare className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" aria-hidden="true" />
                      <textarea
                        id="message"
                        rows={5}
                        value={formData.message}
                        onChange={(e) => handleChange('message', e.target.value)}
                        placeholder="Tell us about your organization, operational requirements, or question..."
                        className="w-full rounded-[10px] border border-input bg-surface-input/60 py-2.5 pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground caret-primary focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                        aria-describedby={errors.message ? 'message-error' : undefined}
                        aria-invalid={Boolean(errors.message)}
                      />
                    </div>
                    {errors.message && (
                      <p id="message-error" className="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">
                        {errors.message}
                      </p>
                    )}
                  </div>

                  <Button type="submit" fullWidth isLoading={submitStatus === 'submitting'} className="gap-2">
                    {submitStatus === 'submitting' ? CONTACT_CONTENT.form.submitting : (
                      <>
                        {CONTACT_CONTENT.form.submit}
                        <Send className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </Button>

                  {submitStatus === 'error' && (
                    <p className="text-sm text-red-600 dark:text-red-400 text-center" role="alert">
                      {CONTACT_CONTENT.form.error}
                    </p>
                  )}
                </form>
              )}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
