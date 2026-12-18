import { Link } from "react-router-dom";
import LegalPageLayout from "@/components/legal/LegalPageLayout";
import LegalBlock from "@/components/legal/LegalBlock";
import { PendingDetail } from "@/components/legal/LegalNotice";

const SECTIONS = [
  { id: "about", title: "About these terms" },
  { id: "accounts", title: "Who can use Sqool Pilot" },
  { id: "school", title: "What your school is responsible for" },
  { id: "use", title: "Acceptable use" },
  { id: "attendance", title: "Attendance and verification" },
  { id: "hr", title: "School HR, careers pages and job board" },
  { id: "academics", title: "Academics, report cards and archiving" },
  { id: "payment", title: "Subscriptions and payment" },
  { id: "data", title: "Your data and your school's data" },
  { id: "cookies", title: "Cookies, browser storage and push alerts" },
  { id: "availability", title: "Availability and changes" },
  { id: "liability", title: "Limitation of liability" },
  { id: "ending", title: "Ending your account" },
  { id: "law", title: "Governing law" },
  { id: "contact", title: "Contact us" },
];

export default function Terms() {
  return (
    <LegalPageLayout
      metaTitle="Terms of Service — Sqool Pilot"
      metaDescription="The terms that govern use of Sqool Pilot school management software by Nigerian private schools, their staff, parents and job applicants."
      title="Terms of Service"
      lede="The agreement between Sqool Pilot and the schools, staff, parents and job applicants who use it."
      updated="19 December 2026"
      sections={SECTIONS}
    >
      <LegalBlock id="about" title="About these terms">
        <p>
          These terms govern your use of Sqool Pilot, the school management platform available at
          sqoolpilot.com, its subdomains and its installable web app. Sqool Pilot is operated from
          Nigeria.
        </p>
        <p>
          By creating a school account, accepting a staff invitation or temporary registration link,
          signing in as a parent, or submitting a job application through a school&rsquo;s careers
          page or the Sqool Pilot Job Board, you agree to these terms. Where you act for a school,
          you agree on the school&rsquo;s behalf. If you do not agree with them, please do not use
          the platform.
        </p>
      </LegalBlock>

      <LegalBlock id="accounts" title="Who can use Sqool Pilot">
        <p>Access to the platform is role-based and belongs to individual adults:</p>
        <ul>
          <li>
            <strong>School owners and administrators.</strong> A school account is created by the
            proprietor or an administrator of a private school. The person who creates it is the
            owner, and is responsible for the account and for everyone invited under it.
          </li>
          <li>
            <strong>Teachers and staff.</strong> Staff join using a manual invitation code, a
            one-time temporary registration link issued by a school administrator, or a direct
            hiring invitation from School HR. Staff may submit profile edit requests, which take
            effect only after administrator approval.
          </li>
          <li>
            <strong>Parents and guardians.</strong> A parent account gains access to the Parent
            Portal only after connecting to a child through a school-issued single-use invite code,
            automatic contact verification, or a manual link request awaiting school administrator
            approval.
          </li>
          <li>
            <strong>Job applicants.</strong> Individuals applying for teaching or school roles via a
            school&rsquo;s public careers page, embedded careers widget or the Sqool Pilot Job Board
            do not create portal accounts; they track their application through a private status
            link.
          </li>
        </ul>
        <p>
          You must be able to enter a binding agreement under Nigerian law, and the details you give
          us must be accurate and kept up to date.
        </p>
      </LegalBlock>

      <LegalBlock id="school" title="What your school is responsible for">
        <p>For each school that uses Sqool Pilot, the school is responsible for:</p>
        <ul>
          <li>
            the records it keeps about students, staff and job applicants, including having a lawful
            basis and any consent needed under Nigerian data protection law to record a child&rsquo;s
            information or photograph, collect staff attendance verification data, and contact
            parents or applicants;
          </li>
          <li>
            keeping login details, invitation codes and temporary registration links private, and
            telling us promptly if an account is compromised;
          </li>
          <li>
            deciding who inside the school has access and which permissions they hold, approving
            parent-student links and staff profile changes, and archiving or removing a staff
            member&rsquo;s access promptly when they leave;
          </li>
          <li>
            the accuracy of what it publishes &mdash; school letterhead and report card details,
            notices, timetables, fee structures, scores, results, automated or edited teacher
            comments, report cards and job vacancies &mdash; and its own statutory records;
          </li>
          <li>paying the subscription fees it owes.</li>
        </ul>
      </LegalBlock>

      <LegalBlock id="use" title="Acceptable use">
        <p>You must not use Sqool Pilot to:</p>
        <ul>
          <li>break the law, or harm or endanger a child or any other person;</li>
          <li>upload content, documents or images you have no right to upload;</li>
          <li>try to reach another school&rsquo;s records or another person&rsquo;s account;</li>
          <li>
            share an account, login, invitation code or temporary registration link with anyone
            outside your school;
          </li>
          <li>
            post fake, misleading, discriminatory or fraudulent job vacancies, or submit automated
            or abusive job applications;
          </li>
          <li>
            copy, resell, reverse-engineer or interfere with the platform, its security, rate
            limits or normal operation;
          </li>
          <li>send unsolicited messages, or upload viruses or other harmful code.</li>
        </ul>
        <p>
          We may suspend or close access, or remove flagged public job listings, where we reasonably
          believe an account or listing is in breach of these terms, or where the law requires it.
        </p>
      </LegalBlock>

      <LegalBlock id="attendance" title="Attendance and verification">
        <p>
          Teacher attendance uses the device&rsquo;s camera and location. A teacher&rsquo;s reference
          photo is reviewed and approved by a school administrator before it can be used. At
          clock-in, the camera image is compared with the stored face descriptor inside the browser
          on the teacher&rsquo;s own device, and only the result of that comparison is recorded.
        </p>
        <p>
          The device location is read at clock-in and clock-out to confirm the teacher is within the
          campus radius and daily schedule (including primary or secondary level windows) the school
          has set. Where a check fails or times out, the teacher may send a captured photo to a
          school administrator, who can approve the clock-in manually.
        </p>
        <p>
          Schools must inform staff, and obtain any agreement the law requires, before collecting a
          reference photo, face descriptor or location data. Camera and location permissions are
          controlled by the device; if they are declined, clock-in will not work. School calendar
          holidays and approved closure days are automatically excluded from attendance absence
          calculations.
        </p>
      </LegalBlock>

      <LegalBlock id="hr" title="School HR, careers pages and job board">
        <p>
          Schools with active accounts may publish job vacancies on their Sqool Pilot careers page,
          embed them on their own website, and optionally list them on the Sqool Pilot Job Board.
          Schools are solely responsible for the accuracy of their vacancy details, their screening
          questions, their interview communications, their hiring decisions, and their compliance
          with Nigerian labour and data protection laws.
        </p>
        <p>
          Sqool Pilot is a software platform, not an employer or recruitment agency. We do not
          guarantee the suitability of any applicant or the authenticity of every third-party
          listing, though visitors can report suspicious listings for platform review.
        </p>
        <p>
          Job applicants must provide truthful information and genuine documents (PDF, DOCX, JPG or
          PNG within published size limits) and must not attempt to bypass verification or
          anti-spam checks.
        </p>
      </LegalBlock>

      <LegalBlock id="academics" title="Academics, report cards and archiving">
        <p>
          Sqool Pilot provides tools for department-based subject allocation, timetable scheduling,
          grade entry, automated teacher comment suggestions, report card generation, graduation,
          and School Archive management.
        </p>
        <p>
          Automated teacher comments, timetable suggestions, admission number suggestions, and
          automatic graduation of a school&rsquo;s configured graduating class are administrative
          aids. Teachers and school administrators are responsible for reviewing and confirming
          final grades, comments, report card details, and student graduation lists before
          publishing or closing an academic year.
        </p>
        <p>
          Archiving a student, staff member, document or academic year moves the record to the
          School Archive (restricted to School Administrators) while keeping historical records
          intact. Archiving is separate from permanent deletion.
        </p>
      </LegalBlock>

      <LegalBlock id="payment" title="Subscriptions and payment">
        <p>
          Schools pay a flat subscription in Naira for the plan they choose, billed monthly or
          annually. The plan details and any free trial in force are shown on the pricing page
          before a school subscribes.
        </p>
        <p>
          Online subscription payments are processed by Paystack. We do not receive or store card
          details. Where a school pays by prior arrangement, the subscription is activated once the
          payment has been confirmed.
        </p>
        <p>
          A subscription runs for the period the school has paid for. A school can stop using Sqool
          Pilot at any time; access ends when the paid period ends.
        </p>
        <PendingDetail>
          Refund terms for unused subscription periods are still being finalised and will be added
          here before they are relied on.
        </PendingDetail>
        <p>
          School fees recorded in Sqool Pilot are an arrangement between the school and its parents.
          Sqool Pilot keeps the fee structures, student fee records, reminders, payment
          declarations, approvals and uploaded receipts; it does not become a party to that
          arrangement, and it does not collect school fees on the school&rsquo;s behalf.
        </p>
      </LegalBlock>

      <LegalBlock id="data" title="Your data and your school's data">
        <p>
          A school owns the records it puts into Sqool Pilot &mdash; student, staff, HR, timetable,
          attendance, results, fee, archive and notice records. We hold and process that information
          to run the service for the school, as described in our{" "}
          <Link to="/privacy">Privacy Policy</Link>.
        </p>
        <p>
          A school is responsible for the images and documents it uploads, such as a school logo, a
          principal&rsquo;s signature, student photos or staff credentials, and confirms it has the
          right to use them.
        </p>
        <p>
          The platform itself &mdash; the software, its design and the Sqool Pilot name &mdash;
          remains ours.
        </p>
      </LegalBlock>

      <LegalBlock id="cookies" title="Cookies, browser storage and push alerts">
        <p>
          Sqool Pilot uses cookies and browser storage to keep you signed in, remember your settings
          across sqoolpilot.com subdomains and, where you allow it, to record how the platform is
          used so we can improve the experience and its performance. The storage the platform needs
          to work is used either way; performance and usage records are only used after you accept
          the banner.
        </p>
        <p>
          Optional web push notifications are delivered on a best-effort basis and depend on device
          settings, browser support and network connectivity. Schools should not rely solely on push
          notifications for urgent or emergency communications.
        </p>
        <p>
          What is stored, and what each item is for, is set out in the{" "}
          <Link to="/privacy">Privacy Policy</Link>. You can change or withdraw your cookie choice
          at any time from Cookie settings in the footer, and declining does not stop you using the
          platform.
        </p>
      </LegalBlock>

      <LegalBlock id="availability" title="Availability and changes">
        <p>
          We work to keep Sqool Pilot available, but we cannot promise uninterrupted service.
          Maintenance, updates, network problems or failures at our hosting, storage and email
          providers can interrupt it. Features may be added, changed or withdrawn as the product
          develops.
        </p>
        <p>
          We may update these terms. When we do, the date at the top of this page changes, and for
          material changes we will tell school owners by email before the change takes effect.
        </p>
      </LegalBlock>

      <LegalBlock id="liability" title="Limitation of liability">
        <p>
          Nothing in these terms limits liability that cannot be limited under Nigerian law,
          including liability for fraud or for death or personal injury caused by negligence.
        </p>
        <p>
          Subject to that, Sqool Pilot is provided on an as-is basis, and we do not warrant that it
          will be free of errors or fit for a particular purpose. We are not liable for indirect or
          consequential loss, or for loss of profit, income or goodwill. Our total liability to a
          school for any claim relating to the service is limited to the subscription that school
          paid in the twelve months before the claim arose.
        </p>
        <p>
          Decisions a school makes using the platform &mdash; academic, staffing, hiring,
          disciplinary and financial &mdash; remain the school&rsquo;s decisions.
        </p>
      </LegalBlock>

      <LegalBlock id="ending" title="Ending your account">
        <p>
          A school owner can delete the school&rsquo;s data, or the whole account, from the
          school&rsquo;s settings after confirming a verification code sent to the owner&rsquo;s
          email. Deleting the account ends access for every user under that school. Individual users
          may also delete their own account from Settings.
        </p>
        <p>
          We may suspend or close an account for non-payment or a serious breach of these terms,
          after giving notice where it is practical to do so.
        </p>
        <p>
          Information a school is legally required to keep, and copies held in backups, may remain
          for a period after deletion.
        </p>
      </LegalBlock>

      <LegalBlock id="law" title="Governing law">
        <p>
          These terms are governed by the laws of the Federal Republic of Nigeria. If a dispute
          arises, please raise it with us first so we can try to resolve it directly. If that does
          not succeed, the courts of Nigeria have jurisdiction.
        </p>
      </LegalBlock>

      <LegalBlock id="contact" title="Contact us">
        <p>
          Questions about these terms can go to{" "}
          <a href="mailto:hello@sqoolpilot.com">hello@sqoolpilot.com</a>. Schools that need help
          using the platform can write to{" "}
          <a href="mailto:support@sqoolpilot.com">support@sqoolpilot.com</a>, or use the{" "}
          <Link to="/contact">contact page</Link>.
        </p>
      </LegalBlock>
    </LegalPageLayout>
  );
}
