export const ONBOARDING_STEPS = {
  admin: [
    {
      id: "school_profile",
      title: "Set up school profile",
      description: "Upload your school logo and confirm your school name.",
      icon: "🏫",
      route: "/admin/settings",
      action: "Take me there",
    },
    {
      id: "add_classes",
      title: "Add classes",
      description: "Create the class groups your school uses (e.g., JSS1, SS2).",
      icon: "📚",
      route: "/admin/classes",
      action: "Take me there",
    },
    {
      id: "add_teachers",
      title: "Add teachers",
      description: "Invite teachers using invite codes or add them manually.",
      icon: "👩‍🏫",
      route: "/admin/teachers",
      action: "Take me there",
    },
    {
      id: "add_students",
      title: "Add students",
      description: "Enroll students and assign them to their classes.",
      icon: "🎓",
      route: "/admin/students",
      action: "Take me there",
    },
    {
      id: "configure_fees",
      title: "Configure fee structure",
      description: "Set up school fees by term so parents can track payments.",
      icon: "💰",
      route: "/admin/fee-structure",
      action: "Take me there",
    },
  ],
  teacher: [
    {
      id: "view_class",
      title: "View your class",
      description: "See your assigned students and class details.",
      icon: "📋",
      route: "/teacher/class",
      action: "Take me there",
    },
    {
      id: "take_attendance",
      title: "Take attendance",
      description: "Mark daily attendance for your students.",
      icon: "✅",
      route: "/teacher/attendance",
      action: "Take me there",
    },
    {
      id: "enter_grades",
      title: "Enter student scores",
      description: "Record CA scores and exam results for your subjects.",
      icon: "📝",
      route: "/teacher/grades",
      action: "Take me there",
    },
    {
      id: "generate_reports",
      title: "Generate report cards",
      description: "View term reports once grades are entered and published.",
      icon: "📄",
      route: "/teacher/grades",
      action: "Take me there",
    },
  ],
  parent: [
    {
      id: "view_children",
      title: "View your child's profile",
      description: "See your linked children's class and school details.",
      icon: "👶",
      route: "/parent",
      action: "Take me there",
    },
    {
      id: "check_fees",
      title: "Check fee statement",
      description: "View outstanding fees and payment history.",
      icon: "🧾",
      route: "/parent/fees",
      action: "Take me there",
    },
    {
      id: "view_attendance",
      title: "View attendance",
      description: "Track your child's daily attendance record.",
      icon: "📅",
      route: "/parent/attendance",
      action: "Take me there",
    },
    {
      id: "download_reports",
      title: "Download report cards",
      description: "Access and download your child's term report card.",
      icon: "📥",
      route: "/parent/grades",
      action: "Take me there",
    },
  ],
};

export const PAGE_CONTEXT_HELP = {
  "/admin": "You're on the admin dashboard. Here you can see your school overview — students, teachers, attendance rate, and fee collection.",
  "/admin/teachers": "You're on the Teachers page. You can add teachers manually or generate invite codes for them to self-register.",
  "/admin/students": "You're on the Students page. Enroll new students, edit profiles, and assign them to classes.",
  "/admin/classes": "You're on the Classes page. Create and manage class groups. Each class can be assigned to a teacher.",
  "/admin/attendance": "You're on the Attendance overview. Review daily attendance, heatmaps, and student attendance history.",
  "/admin/grades": "You're on the Grades page. View all grades, lock/unlock them, and publish report cards to parents.",
  "/admin/fee-structure": "You're on the Fee Structure page. Create fee types (e.g., Tuition, ICT) and set amounts per term.",
  "/admin/fee-records": "You're on Fee Records. Track which students have paid, owe, or have overdue fees.",
  "/admin/settings": "You're on School Settings. Update your school name, logo, and other configuration.",
  "/teacher": "You're on your Teacher Dashboard. Get a quick overview of your class and pending tasks.",
  "/teacher/class": "You're viewing your assigned class. See your students and their details here.",
  "/teacher/attendance": "You're on the Attendance page. Mark today's attendance for your students.",
  "/teacher/grades": "You're on the Grades page. Enter CA scores and exam marks for your subjects.",
  "/parent": "You're on your Parent Dashboard. See a summary of your child's progress at a glance.",
  "/parent/attendance": "You're viewing attendance. This calendar shows your child's daily attendance record.",
  "/parent/grades": "You're on the Grades page. View your child's published report card here.",
  "/parent/fees": "You're on the Fee Statement page. Check how much is owed, paid, and outstanding.",
};

export const getGreeting = (user, schoolName) => {
  const firstName = user?.full_name?.split(" ")[0] || "there";
  const roleMap = {
    admin: `Welcome to Sqool Pilot, ${firstName}! 👋 I'm Pilot AI, your personal guide. Let's get your school set up — it only takes a few minutes.`,
    teacher: `Welcome, ${firstName}! 👋 I'm Pilot AI. I'll show you around the teacher portal so you can manage your class with ease.`,
    parent: `Welcome, ${firstName}! 👋 I'm Pilot AI. Let me walk you through how to track ${firstName === "there" ? "your child" : "your child"}'s progress on Sqool Pilot.`,
  };
  return roleMap[user?.app_role] || `Welcome to Sqool Pilot! I'm Pilot AI, your assistant.`;
};