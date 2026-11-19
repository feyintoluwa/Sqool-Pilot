import { Link } from "react-router-dom";
import LegalPageLayout from "@/components/legal/LegalPageLayout";
import LegalBlock from "@/components/legal/LegalBlock";
import { PendingDetail } from "@/components/legal/LegalNotice";

const SECTIONS = [
  { id: "overview", title: "Who we are and what this covers" },
  { id: "collect", title: "Information we hold" },
  { id: "google", title: "Signing in with Google" },
  { id: "use", title: "How we use it" },
  { id: "face", title: "Face photos and descriptors" },
  { id: "location", title: "Location data" },
  { id: "sharing", title: "Who we share it with" },
  { id: "security", title: "How it is protected" },
  { id: "retention", title: "How long we keep it" },
  { id: "rights", title: "Your rights" },
  { id: "children", title: "Children's information" },
  { id: "cookies", title: "Cookies and browser storage" },
  { id: "changes", title: "Changes and contact" },
];

export default function Privacy() {
  return (
    <LegalPageLayout
      metaTitle="Privacy Policy — Sqool Pilot"
      metaDescription="What personal information Sqool Pilot holds for Nigerian schools, staff and parents, how teacher face verification and location data are used, and how records are protected."
      title="Privacy Policy"
      lede="What personal information the platform holds, why it is held, and the choices people have over it."
      updated="19 November 2026"
      sections={SECTIONS}
    >
      <LegalBlock id="overview" title="Who we are and what this covers">
        <p>
          Sqool Pilot is a school management platform operated from Nigeria. Schools use it to keep
          student and staff records, take attendance, record results and fees, and communicate with
          parents.
        </p>
        <p>
          This policy covers visitors to this website and the school administrators, teachers and
          parents who use the app.
        </p>
        <p>
          For student and staff information, the school decides what is recorded and who inside the
          school can see it. We hold and process that information on the school&rsquo;s instructions.
          A parent who wants to see or correct a child&rsquo;s record should speak to the school
          first.
        </p>
      </LegalBlock>

      <LegalBlock id="collect" title="Information we hold">
        <p>Depending on how a school uses Sqool Pilot, the platform may hold:</p>
        <ul>
          <li>
            <strong>School account:</strong> school name, type, state, city, logo and
            principal&rsquo;s signature, and the administrator&rsquo;s name, email and phone number.
          </li>
          <li>
            <strong>Staff records:</strong> a teacher&rsquo;s name, email, phone, subjects and
            classes, the reference photo submitted for attendance, the face descriptor generated
            from it, and attendance entries with clock-in and clock-out times.
          </li>
          <li>
            <strong>Student records entered by the school:</strong> name, class, admission number,
            admission and birth dates, gender, religion, address, blood group, medical notes, a
            special needs flag, a photograph, and parent or guardian names, emails and phone
            numbers.
          </li>
          <li>
            <strong>Parent access:</strong> the email used to confirm a parent to a child, and the
            feedback a parent sends through the app.
          </li>
          <li>
            <strong>Academic and financial records:</strong> subjects, score entries, results,
            report cards, fee structures, fee records, payment declarations and any receipt uploaded
            with them.
          </li>
          <li>
            <strong>Technical information:</strong> the account signed in and the school it belongs
            to, your cookie choice, and the basic traffic and error information that keeps the
            service working and secure.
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
          <li>verify teacher attendance against the rules the school has set;</li>
          <li>produce results, report cards and fee records for the school;</li>
          <li>
            send the emails the service depends on — invitations, verification codes, payment
            notices and report card notifications;
          </li>
          <li>answer support requests;</li>
          <li>keep the platform secure and understand which parts of it are used.</li>
        </ul>
        <p>We do not sell personal information, and a child&rsquo;s information is never used for advertising.</p>
      </LegalBlock>

      <LegalBlock id="face" title="Face photos and descriptors">
        <p>
          A teacher&rsquo;s reference photo is reviewed by a school administrator before it is used,
          and is kept with the school&rsquo;s records so administrators can review it.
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

      <LegalBlock id="sharing" title="Who we share it with">
        <p>We do not sell personal information. Information is shared only where it is needed:</p>
        <ul>
          <li>
            <strong>Our platform provider.</strong> Application hosting, database storage, file
            storage and email delivery run on the Base44 platform, which processes data so the
            service can operate.
          </li>
          <li>
            <strong>Paystack.</strong> When a school pays its subscription online, payment details
            are handled by Paystack. We receive confirmation of a payment, not card details.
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
          Every record belongs to a school, and access rules keep one school&rsquo;s information
          away from another&rsquo;s. Sensitive fields — such as a school&rsquo;s administrative
          contact details and internal verification codes — are readable only by the school&rsquo;s
          owner and platform administrators. Captured clock-in photos are kept in private storage
          that needs a signed link to open.
        </p>
        <p>
          School owners control who inside the school has access and can withdraw it at any time.
        </p>
      </LegalBlock>

      <LegalBlock id="retention" title="How long we keep it">
        <p>
          School records are kept while the school&rsquo;s account is active. When a school owner
          deletes the school&rsquo;s data or the account, the records are removed from the live
          platform, and access ends for everyone under that school.
        </p>
        <p>
          Copies held in backups, and records a school must keep for statutory reasons, may remain
          for a period after deletion.
        </p>
        <PendingDetail>
          Exact retention periods, including how long backups are kept, are still being confirmed.
        </PendingDetail>
      </LegalBlock>

      <LegalBlock id="rights" title="Your rights">
        <p>
          People have rights over their personal information — to be told what is held, to ask for a
          copy, to have it corrected or deleted, and to object to certain uses.
        </p>
        <p>
          Because a school decides what it records about a student, requests about a child&rsquo;s
          record are usually handled by the school, and we help the school respond. For anything
          else — your own account, a support message, or a request about your own information —
          write to <a href="mailto:hello@sqoolpilot.com">hello@sqoolpilot.com</a>. We reply within a
          reasonable time and may need to confirm your identity first.
        </p>
        <p>
          If you believe your information has been handled badly, you can also raise it with the
          Nigeria Data Protection Commission.
        </p>
      </LegalBlock>

      <LegalBlock id="children" title="Children's information">
        <p>
          Sqool Pilot is used by adults — school administrators, teachers and parents. Children do
          not have accounts.
        </p>
        <p>
          Student information is entered by the school, which is responsible for informing parents
          and obtaining any consent the law requires before recording a child&rsquo;s details,
          photograph or face data.
        </p>
      </LegalBlock>

      <LegalBlock id="cookies" title="Cookies and browser storage">
        <p>
          Sqool Pilot uses cookies and similar browser storage to keep the platform working, to
          remember the choices you make, and — only with your permission — to understand how the
          platform is used so we can improve the experience and keep it performing well.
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
            <strong>Your cookie choice.</strong> Stored in your browser so the banner does not
            appear on every visit.
          </li>
          <li>
            <strong>Theme preference.</strong> Whether you chose the light or the dark view.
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
          platform are used — for example that a school registered, that a subscription was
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