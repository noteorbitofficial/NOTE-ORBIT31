import React from 'react';
import { ArrowRight, BookOpen, ShieldCheck } from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { GENERATED_ASSETS } from '../../data/seedData';

export const AboutPage: React.FC = () => {
  const { websiteSettings, navigateCustomer } = useNoteOrbit();

  return (
    <div className="bg-[#F5E8D9] py-14">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <p className="text-xs font-bold tracking-[0.12em] text-[#5D4B8A] uppercase">
              About NoteOrbit
            </p>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#1C172B] sm:text-4xl">
              {websiteSettings.aboutHeadline}
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-[#554E63]">
              {websiteSettings.aboutStory}
            </p>
            <div className="mt-6 grid grid-cols-2 gap-4 rounded-2xl border border-[#E5D4C2] bg-white p-5">
              <div>
                <p className="font-mono text-2xl font-extrabold tabular-nums text-[#5D4B8A]">8</p>
                <p className="text-xs text-[#554E63]">Curated Disciplines</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-extrabold tabular-nums text-[#1FAA7F]">INR ₹</p>
                <p className="text-xs text-[#554E63]">Transparent Pricing</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigateCustomer('shop')}
              className="mt-7 inline-flex items-center gap-2 rounded-lg bg-[#5D4B8A] px-6 py-3 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
            >
              <span>Explore Digital Editions</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <div className="lg:col-span-6">
            <div className="rounded-[26px] bg-[#9CDAC3] p-4">
              <img
                src={GENERATED_ASSETS.heroLibrary}
                alt="NoteOrbit reading room"
                referrerPolicy="no-referrer"
                className="aspect-[4/3] w-full rounded-[18px] object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const PoliciesPage: React.FC = () => {
  const { websiteSettings } = useNoteOrbit();

  const sections = [
    { title: 'Terms & Licensing', content: websiteSettings.termsPolicy, icon: BookOpen },
    { title: 'Privacy & Data Security', content: websiteSettings.privacyPolicy, icon: ShieldCheck },
    { title: 'Refund Policy', content: websiteSettings.refundPolicy, icon: ShieldCheck },
    { title: 'Digital Delivery Policy', content: websiteSettings.deliveryPolicy, icon: BookOpen },
  ];

  return (
    <div className="bg-[#F5E8D9] py-14">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-extrabold text-[#1C172B]">Policies & Terms</h1>
        <p className="mt-2 text-sm text-[#554E63]">
          Editable directly from Admin Dashboard → Website Settings.
        </p>
        <div className="mt-8 space-y-5">
          {sections.map((sec) => {
            const Icon = sec.icon;
            return (
              <div
                key={sec.title}
                className="rounded-2xl border border-[#E5D4C2] bg-white p-6"
              >
                <div className="flex items-center gap-2 text-[#5D4B8A]">
                  <Icon className="h-4 w-4" />
                  <h2 className="text-base font-extrabold text-[#1C172B]">{sec.title}</h2>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[#554E63]">{sec.content}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
