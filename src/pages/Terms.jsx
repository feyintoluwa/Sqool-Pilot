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
  { id: "payment", title: "Subscriptions and payment" },
  { id: "data", title: "Your data and your school's data" },
  { id: "cookies", title: "Cookies and browser storage" },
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
      metaDescription="The terms that govern use of Sqool Pilot school management software by Nigerian private schools, their staff and parents."
      title="Terms of Service"
      lede="The agreement between Sqool Pilot and the schools, staff and parents who use it."
      updated="19 November 2026"
      sections={SECTIONS}
    >
      <LegalBlock id="about" title="About these terms">
        <p>
          These terms govern your use of Sqool Pilot, the school management platform available at
          sqoolpilot.com and in its app. Sqool Pilot is operated from Nigeria.
        </p>
        <p>
          By creating a school account, accepting a staff invitation or signing in as a parent, you
          agree to these terms. Where you act for a school, you agree on the school&rsquo;s behalf.
          If you do not agree with them, please do not use the platform.
        </p>
      </LegalBlock>

      <LegalBlock id="accounts" title="Who can use Sqool Pilot">
        <p>There are three kinds of access, and each one belongs to a person:</p>
        <ul>
          <li>
            <strong>School owners and administrators.</strong> A school account is created by the
            proprietor or an administrator of a private school. The person who creates it is the
            owner, and is responsible for the account and for everyone invited under it.
          </li>
          <li>
            <strong>Teachers.</strong> Staff join with an invitation code issued by their school or
            by a direct invitation from a school administrator.
          </li>
          <li>
            <strong>Parents and guardians.</strong> A parent account is linked to a child only after
            the school confirms the parent&rsquo;s details.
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
            the records it keeps about students and staff, including having a lawful basis and any
            consent needed to record a child&rsquo;s information, photograph and face data, and to
            contact parents;
          </li>
          <li>
            keeping login details private, and telling us promptly if an account is compromised;
          </li>
          <li>
            deciding who inside the school has access and which permissions they hold, and removing
            that access when a person leaves;
          </li>
          <li>
            the accuracy of what it publishes — notices, fee structures, scores, results and report
            cards — and its own statutory records;
          </li>
          <li>paying the subscription fees it owes.</li>
        </ul>
      </LegalBlock>

      <LegalBlock id="use" title="Acceptable use">
        <p>You must not use Sqool Pilot to:</p>
        <ul>
          <li>break the law, or harm or endanger a child or any other person;</li>
          <li>upload content you have no right to upload;</li>
          <li>try to reach another school&rsquo;s records or another person&rsquo;s account;</li>
          <li>share an account, login or invitation code with anyone outside your school;</li>
          <li>
            copy, resell, reverse-engineer or interfere with the platform, its security or its
            normal operation;
          </li>
          <li>send unsolicited messages, or upload viruses or other harmful code.</li>
        </ul>
        <p>
          We may suspend or close access where we reasonably believe an account is being used in
          breach of these terms, or where the law requires it.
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
          campus radius the school has set. Where a check fails or times out, the teacher may send a
          captured photo to a school administrator, who can approve the clock-in manually.
        </p>
        <p>
          Schools must inform staff, and obtain any agreement the law requires, before collecting a
          reference photo, face descriptor or location data. Camera and location permissions are
          controlled by the device; if they are declined, clock-in will not work.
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
          Sqool Pilot keeps the records, reminders and payment declarations; it does not become a
          party to that arrangement, and it does not collect school fees on the school&rsquo;s
          behalf.
        </p>
      </LegalBlock>

      <LegalBlock id="data" title="Your data and your school's data">
        <p>
          A school owns the records it puts into Sqool Pilot — student, staff, attendance, results,
          fee and notice records. We hold and process that information to run the service for the
          school, as described in our <Link to="/privacy">Privacy Policy</Link>.
        </p>
        <p>
          A school is responsible for the images it uploads for its own profile, such as a logo or a
          principal&rsquo;s signature, and confirms it has the right to use them.
        </p>
        <p>
          The platform itself — the software, its design and the Sqool Pilot name — remains ours.
        </p>
      </LegalBlock>

      <LegalBlock id="cookies" title="Cookies and browser storage">
        <p>
          Sqool Pilot uses cookies and browser storage to keep you signed in, remember your settings
          and, where you allow it, to record how the platform is used so we can improve the
          experience and its performance. The storage the platform needs to work is used either way;
          performance and usage records are only used after you accept the banner.
        </p>
        <p>
          What is stored, and what each item is for, is set out in the{" "}
          <Link to="/privacy">Privacy Policy</Link>. You can change or withdraw your choice at any
          time from Cookie settings in the footer, and declining does not stop you using the
          platform.
        </p>
      </LegalBlock>

      <LegalBlock id="availability" title="Availability and changes">
        <p>
          We work to keep Sqool Pilot available, but we cannot promise uninterrupted service.
          Maintenance, updates, network problems or failures at our hosting and email providers can
          interrupt it. Features may be added, changed or withdrawn as the product develops.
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
          Decisions a school makes using the platform — academic, staffing, disciplinary and
          financial — remain the school&rsquo;s decisions.
        </p>
      </LegalBlock>

      <LegalBlock id="ending" title="Ending your account">
        <p>
          A school owner can delete the school&rsquo;s data, or the whole account, from the
          school&rsquo;s settings after confirming a verification code sent to the owner&rsquo;s
          email. Deleting the account ends access for every user under that school.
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