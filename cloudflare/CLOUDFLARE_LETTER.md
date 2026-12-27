# Letter to Cloudflare

Fill in the brackets, then send it from the e-mail address of the account owner: open a case in the Cloudflare dashboard and send a copy by post to the notice address of the Self-Serve Subscription Agreement, section 17.4 (Cloudflare, Inc., 101 Townsend St., San Francisco, CA 94107, USA). Nothing has been sent.

---

[Full name of the account owner]
[Company or school, address, country]
[E-mail] · Cloudflare account ID: [ID]
[City, date]

Cloudflare, Inc.
Attn: Legal Department
101 Townsend St., San Francisco, CA 94107, USA

**Subject: Written clarification on Workers AI in an educational application used by minors**

Dear Cloudflare Legal and Privacy Teams,

We are preparing Sprachio, a web application in which school pupils practise writing German. Some pupils are under 18, and some may be under 16. Before any pupil uses it on Cloudflare, we would like to be sure that our use of Workers AI is allowed and that we describe the data processing correctly to schools and parents. The published terms do not answer this, so we are asking for a written reply.

**How we use the service**

- Workers, D1, KV, R2 and Turnstile run the application. Workers AI runs `@cf/google/gemma-4-26b-a4b-it`.
- With permission, a pupil's text or a photo of a handwritten page is sent to the model, which returns suggestions on grammar and structure.
- E-mail addresses, links and phone numbers are removed from the text first. Names inside a text, and photos, are not.
- For school work, the suggestion is a private draft. The pupil sees it only after a teacher has reviewed, edited and approved it. It is never an official grade and never decides admission or progression.
- We do not infer emotions, build profiles or use biometric data. The interface says that the feedback comes from AI.
- At present only invented test data is used.

**Our questions**

1. *Minors.* Do your terms, including the Service-Specific Terms and the AI Services Acceptable Use Policy (last updated 14 December 2026), allow a customer to offer an application built on Workers AI to end users under 18? Under 16? Under 13? If there are conditions, such as consent from parents or the school, which are they?
2. *Age threshold.* You announced a change of the age threshold from 18 to 16 from 15 January 2027. Does it concern only the person who holds the Cloudflare account, or also the end users of a customer's application?
3. *Consequential decisions.* Section 4.1 of the AI policy sets conditions for consequential decisions in education. Does feedback that a teacher must approve, and that is not a grade, fall under it? If so, is the process above sufficient human oversight?
4. *Model and routing.* Some responses name the model `gemma-4-26b-a4b-it-external`. What does "external" mean? Are requests to this model ever processed by a third-party provider (clauses 7 and 8.2 of the Workers AI terms)? If so, by whom, and how can we rule it out?
5. *Data.* Do zero retention and the exclusion from training apply without exception to texts and images sent to this model, including abuse scanning and its logs? How long is any scanned content or metadata kept?
6. *Location.* In which countries may inference for this model take place? Can it be limited to the European Union, together with a D1 database created with the `eu` jurisdiction and Workers with regional restrictions? On which plan?
7. *Brazil.* Many of our pupils are in Brazil. The Customer DPA (version 6.4) covers European and United States law. Will you sign the standard contractual clauses of the Brazilian data protection authority (ANPD Resolution 19/2024, Annex II), or which mechanism do you offer for transfers under the LGPD?
8. *Children's data in the DPA.* Does the DPA apply in full to personal data of pupils under 18, although Annex 1 does not mention them?
9. *Changes.* How will you tell us in advance if a model, its provider or its terms change in a way that affects minors?

Please reply in writing to [e-mail], naming the terms and the date your answer is based on. We will keep pupils' data off the service until we have it, so an indication of when to expect an answer would help our planning. If another team is responsible, we would be grateful if you could forward this letter or tell us whom to contact.

Thank you for your help.

Yours sincerely,

[Signature]
[Full name, role]
