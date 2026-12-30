'use client';

import { useCallback, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Dumbbell, Scissors, Stethoscope } from 'lucide-react';
import { portal } from '@/lib/portal-client';
import { BusinessLocation } from './BusinessLocation';
import styles from './business-onboarding.module.css';

const categories = [
  ['hospital','Clinic or hospital',Stethoscope],
  ['salon','Salon or beauty parlour',Scissors],
  ['gym','Gym or fitness studio',Dumbbell],
] as const;

export function BusinessApplication({ email }: { email: string }) {
  const [step,setStep] = useState<'details'|'location'>('details');
  const [name,setName] = useState('');
  const [categoryCode,setCategory] = useState('');
  const [staffSize,setStaffSize] = useState('');
  const [locationData,setLocation] = useState<{city:string;address:string;pin:{lat:number;lon:number} | null}>({city:'',address:'',pin:null});
  const updateLocation = useCallback((city:string,address:string,pin:{lat:number;lon:number} | null) => {
    setLocation({city,address,pin});
  }, []);
  const [submitted,setSubmitted] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');

  if (submitted) return <div className={styles.application} aria-labelledby="onboarding-received">
    <h1 id="onboarding-received">We received your details</h1>
    <p>Our team will review your business information and contact you at <strong>{email}</strong> about verification and the next steps.</p>
    <a className={styles.secondary} href="/business/status">View application status</a>
  </div>;

  return <form className={styles.application} onSubmit={async (event) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (step === 'details') { setStep('location'); return; }
    const { city,address,pin } = locationData;
    if (!city || !pin || !address.trim()) { setError('Select a city, place a pin and confirm the address.'); return; }
    setBusy(true);
    try {
      await portal('customer','business-applications/workspace',{
        name,categoryCode,staffSize,city,address,latitude:pin.lat,longitude:pin.lon,
      });
      setBusy(false);
      setSubmitted(true);
      window.scrollTo(0, 0);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }}>
    <div className={styles.questionBody}>
      {step === 'details' ? <>
        <h1>Tell us about your business</h1>
        <p className={styles.kicker}>Signed in as {email}</p>
        <label className={styles.inputLabel}>Business name
          <input autoComplete="organization" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <fieldset className={styles.categories}>
          <legend>What kind of business do you run?</legend>
          <div>{categories.map(([value,label,Icon]) => <label key={value}>
            <input type="radio" name="category" required checked={categoryCode === value} onChange={() => setCategory(value)} />
            <Icon aria-hidden="true" size={24} />
            <span>{label}</span>
            {categoryCode === value && <Check className={styles.categoryCheck} size={16} aria-hidden="true" />}
          </label>)}</div>
        </fieldset>
        <label className={styles.inputLabel}>How many people work here?
          <select required value={staffSize} onChange={(event) => setStaffSize(event.target.value)}>
            <option value="" disabled>Select team size</option>
            <option value="1">Just me</option><option value="2-5">2–5 people</option><option value="6-15">6–15 people</option>
            <option value="16-50">16–50 people</option><option value="51+">51 or more people</option>
          </select>
        </label>
      </> : <>
        <h1>Where’s your business?</h1>
        <p className={styles.description}>Choose your city, then mark your entrance or building on the map.</p>
        <BusinessLocation {...locationData} onChange={updateLocation} />
      </>}
      {error && <p role="alert">{error}</p>}
    </div>
    <div className={styles.formActions}>
      {step === 'location' && <button type="button" className={styles.secondary} disabled={busy} onClick={() => {
        setError(''); setStep('details');
      }}><ArrowLeft size={17} aria-hidden="true" /> Back</button>}
      <button className={styles.primary} disabled={busy}>
        {busy ? 'Submitting…' : step === 'details' ? 'Continue' : 'Submit business details'} <ArrowRight size={17} aria-hidden="true" />
      </button>
    </div>
  </form>;
}
