import { Link } from "react-router-dom";
import LegalPageLayout from "@/components/legal/LegalPageLayout";
import LegalBlock from "@/components/legal/LegalBlock";

const SECTIONS = [
  { id: "overview", title: "Who we are and what this covers" },
  { id: "collect", title: "Information we hold" },
  { id: "google", title: "Signing in with Google" },
  { id: "use", title: "How we use it" },
  { id: "face", title: "Face photos and descriptors" },
  { id: "location", title: "Location data" },
  { id: "recruitment", title: "Job applications and recruitment" },
  { id: "push", title: "Web push notifications" },
  { id: "sharing", title: "Who we share it with" },
  { id: "security", title: "How it is protected" },
  { id: "retention", title: "Archives, retention and deletion" },
  { id: "rights", title: "Your rights" },
  { id: "children", title: "Children's information" },
  { id: "cookies", title: "Cookies and browser storage" },
  { id: "changes", title: "Changes and contact" },
];

export default function Privacy() {
  return (
    <LegalPageLayout
      metaTitle="Privacy Policy — Sqool Pilot"
      metaDescription="What personal information Sqool Pilot holds for Nigerian schools, staff, parents and job applicants, how attendance verification, recruitment, storage and notifications work, and how records are protected."
      title="Privacy Policy"
      lede="What personal information the platform holds, why it is held, and the choices people have over it."
      updated="19 December 2026"
      sections={SECTIONS}
    >
      <LegalBlock id="overview" title="Who we are and what this covers">
        <p>
          Sqool Pilot is a school management platform operated from Nigeria. Private nursery,
          primary and secondary schools use it to manage student and staff records, departments and
          subject enrollments, timetables, attendance, grades and report cards, school fees, parent
          communication, staff recruitment and onboarding, and school archives.
        </p>
        <p>
          This policy covers visitors to our website, job applicants who apply through a
          school&rsquo;s careers page or the Sqool Pilot Job Board, and the school administrators,
          teachers and parents who use the app.
        </p>
        <p>
          For student, staff and recruitment information, the school decides what is recorded and
          who inside the school can see it. We hold and process that information on the
          school&rsquo;s instructions in line with the Nigeria Data Protection Act (NDPA) and
          Nigeria Data Protection Regulation (NDPR). A parent who wants to see or correct a
          child&rsquo;s record should speak to the school first.
        </p>
      </LegalBlock>

      <LegalBlock id="collect" title="Information we hold">
        <p>Depending on how a school uses Sqool Pilot, the platform may hold:</p>
        <ul>
          <li>
            <strong>School account &amp; report card branding:</strong> school name, type, state,
            city, address, telephone, email, public careers slug, school logo, principal&rsquo;s
            signature, academic years, terms, school calendar events/closures, and administrator
            names, emails and phone numbers.
          </li>
          <li>
            <strong>Staff &amp; HR records:</strong> a staff member&rsquo;s name, email, phone,
            address, emergency contact, staff ID, qualification, subjects and classes, timetable
            assignments, onboarding checklist documents (such as signed contract, ID, guarantor
            form, passport photograph, academic certificates, TRCN or NYSC certificates, and referee
            details), profile edit requests, the reference photo submitted for attendance, the face
            descriptor generated from it, and attendance entries with clock-in and clock-out times.
          </li>
          <li>
            <strong>Student records entered by the school:</strong> name, class, senior secondary
            department and enrolled subjects, admission number, admission and birth dates, gender,
            religion, address, blood group, medical notes, a special needs flag, a student
            photograph, graduation/archive status, and parent or guardian names, emails and phone
            numbers.
          </li>
          <li>
            <strong>Parent access &amp; linking:</strong> parent name, email, phone, relationship to
            the student, invite code or manual verification requests used to link a parent to a
            child, and any feedback or payment proofs a parent submits through the app.
          </li>
          <li>
            <strong>Academic and financial records:</strong> subjects, score entries, teacher
            comments, results, generated report cards, fee structures, student fee records, payment
            declarations, approval records, and any payment receipts uploaded.
          </li>
          <li>
            <strong>Recruitment records:</strong> information submitted by job applicants on a
            school&rsquo;s careers page or the Sqool Pilot Job Board, explained in detail in
            &ldquo;Job applications and recruitment&rdquo; below.
          </li>
          <li>
            <strong>Notification &amp; technical information:</strong> the account signed in and the
            school it belongs to, opt-in web push subscription endpoints, audit logs of sensitive
            administrative actions, your cookie choice, and basic traffic, rate-limiting and error
            information that keeps the service working and secure.
          </li>
          <li>
            <strong>Google account information, if you choose to sign in with Google:</strong> your
            name, email address and Google account identifier. The next section explains this in
            full.
          </li>
        </ul>
        <p>Messages sent to our support addresses are kept so we can answer them.</p>
      </LegalBlock>

      <LegalBlock id="google" title="Signing in with Google">
        <p>
          A school administrator, teacher or parent can create an account or sign in with Google
          instead of choosing a password. When you pick that option, Google shows you what Sqool
          Pilot is asking for and you decide whether to continue. Nothing is shared with us unless
          you agree.
        </p>
        <p>From your Google account we receive only three things:</p>
        <ul>
          <li>
            <strong>Your name</strong> &mdash; used to fill in the name on your Sqool Pilot account.
          </li>
          <li>
            <strong>Your email address</strong> &mdash; used as the identity of your account, to work
            out whether you are signing in as a school owner, a teacher or a parent, and to send the
            emails the service depends on, such as invitations, verification codes and payment
            notices.
          </li>
          <li>
            <strong>Your Google account identifier</strong> &mdash; a number Google uses for your
            account, kept so the same Google account is recognised each time you sign in.
          </li>
        </ul>
        <p>
          We ask for nothing else. We do not request access to Gmail, Google Drive, Google Calendar,
          Google Contacts, Google Photos or any other Google service, so we cannot read them. We
          never receive your Google password. A Google profile picture is not requested or stored.
        </p>
        <p>
          Google account information is used only to create your account, sign you in and secure it.
          It is not used for advertising, it is not sold or rented, and it is not used to build a
          profile of you or to work out anything about you beyond who you are inside your school.
        </p>
        <p>
          Your name, email and Google account identifier are stored on your account record inside
          your school&rsquo;s workspace on the Base44 platform, under the access rules described in
          &ldquo;How it is protected&rdquo; below. They are not shared with anyone beyond the
          parties listed in &ldquo;Who we share it with&rdquo;, and they are kept for as long as your
          account exists. When your account is deleted they are removed with it, and a Google
          account that has been removed can no longer sign in to Sqool Pilot.
        </p>
        <p>
          You can stop Sqool Pilot using your Google account whenever you like: open your Google
          Account permissions at{" "}
          <a
            href="https://myaccount.google.com/permissions"
            target="_blank"
            rel="noopener noreferrer"
          >
            myaccount.google.com/permissions
          </a>{" "}
          and remove Sqool Pilot. That ends future sign-in with Google but does not by itself delete
          a record the school still needs; to have your account and its details deleted, ask us as
          described in &ldquo;Your rights&rdquo;. If you signed up with a password, your account is
          not affected.
        </p>
        <p>
          Sqool Pilot&rsquo;s use and transfer to any other app of information received from Google
          APIs will adhere to the{" "}
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements.
        </p>
      </LegalBlock>

      <LegalBlock id="use" title="How we use it">
        <p>Personal information is used to:</p>
        <ul>
          <li>run a school&rsquo;s account and give each person the access their role allows;</li>
          <li>
            verify teacher attendance against the campus area, schedule and level rules the school
            has set;
          </li>
          <li>
            manage class rosters, departments, enrolled subjects, timetables, student attendance,
            results, report cards, fee structures and fee records;
          </li>
          <li>
            operate a school&rsquo;s recruitment pipeline, verify applicant emails, schedule
            interviews, and onboard newly hired teachers;
          </li>
          <li>
            send the emails and opt-in push alerts the service depends on &mdash; invitations,
            one-time verification codes, interview or application status updates, school notices,
            payment notifications and report card alerts;
          </li>
          <li>maintain audit trails, prevent spam or brute-force abuse, and answer support requests;</li>
          <li>keep the platform secure and understand which parts of it are used.</li>
        </ul>
        <p>
          We do not sell personal information, and a child&rsquo;s information is never used for
          advertising. Image cleanup tools (such as removing paper backgrounds from a
          principal&rsquo;s signature or school logo) run locally in the administrator&rsquo;s
          browser before upload.
        </p>
      </LegalBlock>

      <LegalBlock id="face" title="Face photos and descriptors">
        <p>
          A teacher&rsquo;s reference photo is reviewed by a school administrator before it is used,
          and is kept privately with the school&rsquo;s records so administrators can review it.
        </p>
        <p>
          The face descriptor is a list of numbers produced by a face recognition model that runs in
          the browser on the teacher&rsquo;s device. It is stored in a separate record that only that
          teacher and the school&rsquo;s administrators can read.
        </p>
        <p>
          At clock-in, the camera image is compared with the stored descriptor on the device. The
          live camera image is not sent for matching; only the result of the comparison is recorded.
          If the check fails, the teacher may send a captured photo to a school administrator for a
          manual decision, and that photo is stored privately.
        </p>
        <p>
          Face data is used for attendance verification only. It is not used to identify anyone
          elsewhere in the app, and it is deleted with the teacher&rsquo;s record or replaced when a
          new reference photo is approved.
        </p>
      </LegalBlock>

      <LegalBlock id="location" title="Location data">
        <p>
          Teacher clock-in and clock-out read the device&rsquo;s location to confirm the teacher is
          within the campus area the school has set. The latitude and longitude at those moments are
          stored with the attendance entry.
        </p>
        <p>
          Location is read while a teacher is on the attendance screen. It is not tracked in the
          background.
        </p>
      </LegalBlock>

      <LegalBlock id="recruitment" title="Job applications and recruitment">
        <p>
          Schools can publish job vacancies on their own Sqool Pilot careers page, embed their
          vacancies on their school website, or list them on the Sqool Pilot Job Board. Applicants
          do not need a Sqool Pilot account to apply.
        </p>
        <p>When you apply for a vacancy, we collect and share with that school:</p>
        <ul>
          <li>
            your full name, phone number, email address (verified by a one-time code),
            qualification, years of experience, subjects you can teach, answers to screening
            questions, optional cover note, and your uploaded CV and supporting documents;
          </li>
          <li>
            your NDPR/NDPA recruitment consent confirmation and timestamp, plus anti-bot and
            rate-limiting metadata used to block automated spam and duplicate applications.
          </li>
        </ul>
        <p>
          Each application receives a reference number and a private, unguessable status link. Only
          administrators of the school that received the application can view your details; internal
          administrator notes are never shown on the status page. Platform super administrators may
          access an application only for support or abuse-report review, and every such view is
          logged.
        </p>
        <p>
          Schools set a recruitment retention period (default 12 months) after which rejected
          applicants&rsquo; personal data is automatically anonymised or deleted. You may also
          request immediate deletion of your application data directly from your application status
          page.
        </p>
      </LegalBlock>

      <LegalBlock id="push" title="Web push notifications">
        <p>
          Administrators, teachers and parents can optionally enable browser or home-screen push
          notifications. When enabled, your browser generates a push subscription endpoint and keys
          that we store against your account so we can deliver school alerts (such as notices,
          attendance updates, fee notices and report card alerts) to that device.
        </p>
        <p>
          Push notifications are strictly opt-in. You can disable them at any time in your Settings
          page or through your browser or device notification settings, which removes the
          subscription.
        </p>
      </LegalBlock>

      <LegalBlock id="sharing" title="Who we share it with">
        <p>We do not sell personal information. Information is shared only where it is needed:</p>
        <ul>
          <li>
            <strong>Base44 (core platform provider).</strong> Application hosting, database storage,
            authentication and transactional email delivery run on the Base44 platform, which
            processes data so the service can operate.
          </li>
          <li>
            <strong>Cloudflare R2 (private media storage).</strong> Uploaded student photos, staff
            reference/attendance photos, onboarding documents and job application files are stored
            in private Cloudflare R2 object storage and accessed only through short-lived signed
            links.
          </li>
          <li>
            <strong>Paystack.</strong> When a school pays its subscription online, payment details
            are handled by Paystack. We receive confirmation of a payment, not card details.
          </li>
          <li>
            <strong>Browser push services.</strong> If you opt in to web push notifications,
            encrypted notification payloads pass through your browser vendor&rsquo;s push service
            (such as Apple, Google or Mozilla) to reach your device.
          </li>
          <li>
            <strong>Within the school.</strong> School administrators see their own school&rsquo;s
            records, to the extent the owner has granted them access.
          </li>
          <li>
            <strong>Where the law requires it,</strong> for example in response to a valid request
            from a competent Nigerian authority.
          </li>
        </ul>
      </LegalBlock>

      <LegalBlock id="security" title="How it is protected">
        <p>
          Every record belongs to a school, and server-side access rules keep one school&rsquo;s
          information isolated from another&rsquo;s. School Archive records are accessible only to
          authorised School Administrators. Sensitive fields &mdash; such as a school&rsquo;s
          administrative contact details, invitation tokens and internal verification codes &mdash;
          are protected by server-side checks and rate limiting. Uploaded photos and documents in
          private storage require short-lived signed links to open.
        </p>
        <p>
          School owners control who inside the school has access and can withdraw or archive a staff
          member&rsquo;s access at any time, immediately ending their sign-in for that school.
        </p>
      </LegalBlock>

      <LegalBlock id="retention" title="Archives, retention and deletion">
        <p>
          Active school records are kept while the school&rsquo;s account is active. When a student
          graduates or leaves, or when a staff member departs, schools may move the record into the{" "}
          <strong>School Archive</strong> rather than permanently deleting it. Archiving ends active
          staff access while preserving historical grades, attendance, fees, documents and audit
          history for statutory and transcript needs.
        </p>
        <p>
          Permanent deletion is kept separate from archiving via the Recycle Bin and School
          Settings. When a school owner deletes the school&rsquo;s data or the account (after email
          code verification), live records are removed and access ends for everyone under that
          school. Individual users may also delete their own personal account from Settings.
        </p>
        <p>
          Recruitment data for rejected applicants is automatically anonymised or deleted after the
          school&rsquo;s configured retention period (default 12 months), or earlier if the
          applicant requests deletion from their status page. Copies held in routine backups, and
          records a school must retain under Nigerian law, may remain for a limited period after
          deletion.
        </p>
      </LegalBlock>

      <LegalBlock id="rights" title="Your rights">
        <p>
          Under Nigerian data protection law (NDPA/NDPR), you have rights over your personal
          information &mdash; to be told what is held, to ask for a copy, to have it corrected or
          deleted, to withdraw consent, and to object to certain uses.
        </p>
        <p>
          Because a school decides what it records about a student or staff member, requests about a
          child&rsquo;s or staff record are usually handled by the school, and we help the school
          respond. Job applicants can request deletion directly from their application status page.
          For anything else &mdash; your own account, a support message, or a request about your own
          information &mdash; write to{" "}
          <a href="mailto:hello@sqoolpilot.com">hello@sqoolpilot.com</a>. We reply within a
          reasonable time and may need to confirm your identity first.
        </p>
        <p>
          If you believe your information has been handled badly, you can also raise it with the
          Nigeria Data Protection Commission (NDPC).
        </p>
      </LegalBlock>

      <LegalBlock id="children" title="Children's information">
        <p>
          Sqool Pilot is used by adults &mdash; school administrators, teachers and parents.
          Children do not have accounts.
        </p>
        <p>
          Student information is entered by the school, which is responsible for informing parents
          and obtaining any consent the law requires before recording a child&rsquo;s details,
          academic records or photograph.
        </p>
      </LegalBlock>

      <LegalBlock id="cookies" title="Cookies and browser storage">
        <p>
          Sqool Pilot uses cookies and similar browser storage to keep the platform working, to
          remember the choices you make across sqoolpilot.com and its subdomains, and &mdash; only
          with your permission &mdash; to understand how the platform is used so we can improve the
          experience and keep it performing well.
        </p>
        <p>
          <strong>Essential.</strong> This storage is needed for the platform to work, so it is used
          whether or not you accept the banner:
        </p>
        <ul>
          <li>
            <strong>Sign-in session.</strong> A cookie that keeps you signed in as you move between
            pages, and ends when you sign out or the session expires.
          </li>
          <li>
            <strong>Your cookie choice.</strong> Stored in your browser and shared across
            sqoolpilot.com subdomains so the banner does not reappear when you sign in or create an
            account.
          </li>
          <li>
            <strong>Theme and install prompt preferences.</strong> Whether you chose light or dark
            mode, and whether you dismissed the &ldquo;Add to Home Screen&rdquo; prompt.
          </li>
          <li>
            <strong>Panel and notification state.</strong> Whether a side panel was left open, and
            which in-app notifications you have already seen.
          </li>
          <li>
            <strong>Attendance marked offline.</strong> Entries taken while a device had no
            connection are held in the browser until they can be sent.
          </li>
          <li>
            <strong>Pending payment reference.</strong> A reference kept so a Paystack subscription
            payment can be confirmed when you return to the app.
          </li>
          <li>
            <strong>Referral code.</strong> A code from a referral link, kept so it can be credited
            if a school registers from that link.
          </li>
        </ul>
        <p>
          <strong>Performance and usage.</strong> With your permission, we record which parts of the
          platform are used &mdash; for example that a school registered, that a subscription was
          activated, or that a student record was opened or edited. These are counts of actions
          inside Sqool Pilot, used to see what works, what is slow and where the platform should
          improve. They are not used to build an advertising profile of you, and they are not sold
          or shared with advertisers.
        </p>
        <p>
          <strong>What we do not use.</strong> No advertising or social media tracking cookies, no
          cross-site tracking pixels, and no profile of your browsing elsewhere. If you decline, only
          the essential storage listed above is used, and no performance or usage records are kept.
        </p>
        <p>
          Payment pages operated by Paystack may set their own cookies on Paystack&rsquo;s domain,
          under Paystack&rsquo;s own policy.
        </p>
        <p>
          You can change or withdraw your choice at any time through Cookie settings in the footer.
          Your choice is kept in your browser, and withdrawing it stops performance and usage
          storage from being used.
        </p>
      </LegalBlock>

      <LegalBlock id="changes" title="Changes and contact">
        <p>
          This policy may be updated as the platform changes. The date at the top of the page shows
          the current version, and for material changes school owners are told by email.
        </p>
        <p>
          Privacy questions can go to{" "}
          <a href="mailto:hello@sqoolpilot.com">hello@sqoolpilot.com</a>, or through the{" "}
          <Link to="/contact">contact page</Link>. Read the{" "}
          <Link to="/terms">Terms of Service</Link> for the agreement that governs use of the
          platform.
        </p>
      </LegalBlock>
    </LegalPageLayout>
  );
}
