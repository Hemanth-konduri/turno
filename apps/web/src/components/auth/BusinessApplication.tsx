'use client';
import { useState, type FormEvent } from 'react';
import styles from './business-onboarding.module.css';
import { portal } from '@/lib/portal-client';
const labels: Record<string, string> = {
  ownerName: 'Owner full name',
  contactPhone: 'Contact phone',
  name: 'Public business name',
  legalName: 'Registered legal name',
  slug: 'Workspace ID',
  categoryCode: 'Business category',
  description: 'Business description',
  branchName: 'Branch name',
  addressLine1: 'Street address',
  city: 'City',
  state: 'State or region',
  postalCode: 'Postal code',
  timezone: 'Time zone',
};
const questions = Object.keys(labels);
const documentsStep = questions.length;
const reviewStep = documentsStep + 1;
export function BusinessApplication({
  owner,
  email,
}: {
  owner: string;
  email: string;
}) {
  const [step, setStep] = useState(0),
    [values, setValues] = useState<Record<string, string>>({
      ownerName: owner,
      timezone: 'Asia/Kolkata',
      categoryCode: 'hospital',
    }),
    [files, setFiles] = useState<Record<string, File | undefined>>({}),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [documentLabels, setDocumentLabels] = useState<Record<string, string>>({});
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (step === documentsStep && Object.keys(documentLabels).some((key) => !files[key] || files[key]!.size > 1048576)) {
      setError('Choose a PDF up to 1 MB for each verification item.');
      return;
    }
    if (step === documentsStep - 1) {
      setBusy(true);
      try {
        const requirements = await portal<{ type: string; label: string }[]>(
          'customer', 'business-applications/requirements?category=' + values.categoryCode,
        );
        setDocumentLabels(Object.fromEntries(requirements.map(({ type, label }) => [type, label])));
      } catch (err) {
        setError((err as Error).message);
        return;
      } finally {
        setBusy(false);
      }
    }
    if (step < reviewStep) {
      setStep(step + 1);
      window.scrollTo(0, 0);
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const documents = await Promise.all(Object.keys(documentLabels).map(async (key) => {
        const file = files[key];
        if (!file) throw new Error('Attach all required documents.');
        const pdf = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.onerror = () => reject(new Error('Could not read ' + file.name));
          reader.readAsDataURL(file);
        });
        return [key, pdf];
      }));
      await portal('customer', 'businesses/apply', { ...values, documents: Object.fromEntries(documents) });
      location.assign('/business/status');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const question = questions[step];
  const categoryLabels: Record<string, string> = { hospital: 'Clinic or hospital', salon: 'Salon', gym: 'Gym' };
  return (
    <form onSubmit={submit}>
      <p className={styles.kicker}>Business application</p>
      <h1 key={step} aria-live="polite" id="application-question">
        {question ? labels[question] : step === documentsStep ? 'Upload your documents' : 'Review your application'}
      </h1>
      {question === 'ownerName' && <p className={styles.description}>Applying with {email}</p>}
      {question === 'slug' && <p className={styles.description}>Use lowercase letters, numbers and hyphens. Your team will use this ID to sign in.</p>}
      {question === 'contactPhone' && <p className={styles.description}>Use a number where your business can be reached, including the country code.</p>}
      {question === 'timezone' && <p className={styles.description}>Use a time zone such as Asia/Kolkata.</p>}
      {question && (question === 'categoryCode' ? (
        <select aria-labelledby="application-question" value={values[question]} onChange={(e) => setValues({ ...values, [question]: e.target.value })}>
          {Object.entries(categoryLabels).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
      ) : (
        <input key={question} aria-labelledby="application-question" required
          maxLength={question === 'slug' ? 63 : 500}
          pattern={question === 'slug' ? '[a-z0-9][a-z0-9\\-]{1,62}' : undefined}
          type={question === 'contactPhone' ? 'tel' : 'text'}
          value={values[question] || ''}
          onChange={(e) => setValues({ ...values, [question]: e.target.value })}
        />
      ))}
      {step === documentsStep && <>
        <p className={styles.description}>Attach one PDF per item. Each file can be up to 1 MB.</p>
        {Object.entries(documentLabels).map(([key, label]) => (
          <label className={styles.upload} key={key}>
            {label}
            <input type="file" accept=".pdf,application/pdf"
              onChange={(e) => setFiles({ ...files, [key]: e.target.files?.[0] })} />
            {files[key] && <small>Selected file: {files[key]?.name}</small>}
          </label>
        ))}
      </>}
      {step === reviewStep && <>
        <p className={styles.description}>Check your details and files before sending them to Turno for verification.</p>
        <dl className={styles.review}>
          {Object.entries(labels).map(([key, label]) => (
            <div key={key}><dt>{label}</dt><dd>{key === 'categoryCode' ? categoryLabels[values[key]] : values[key]}</dd></div>
          ))}
          {Object.entries(documentLabels).map(([key, label]) => (
            <div key={key}><dt>{label}</dt><dd>{files[key]?.name}</dd></div>
          ))}
        </dl>
      </>}
      {error && <p role="alert">{error}</p>}
      <div className={styles.actions}>
        {step > 0 && <button type="button" className={styles.secondary} disabled={busy}
          onClick={() => { setError(''); setStep(step - 1); window.scrollTo(0, 0); }}>Back</button>}
        <button type="submit" className={styles.primary} disabled={busy}>
          {busy ? 'Please wait…' : step === reviewStep ? 'Submit for verification' : 'Continue'}
        </button>
      </div>
    </form>
  );
}
