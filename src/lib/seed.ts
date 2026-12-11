import { generateMonthlyRoster } from "@/engine/scheduler";
import { DEFAULT_WORKFORCE_POLICY, recordRosterVersion } from "@/lib/governance";
import type {
  AppDatabaseState,
  Assignment,
  AvailabilityEvent,
  Brand,
  BrandProcessConfig,
  Employee,
  Pod,
  Process,
  PublicHoliday,
} from "@/types/roster";

export const DEFAULT_MONTH = "2026-12";

export function createSeedState(): AppDatabaseState {
  const pods: Pod[] = [
    {
      id: "pod-alpha",
      name: "Pod Alpha — Beauty & Skincare",
      description: "High-touch D2C beauty, skincare, and personal care brands.",
      podLeadId: "emp-1",
    },
    {
      id: "pod-beta",
      name: "Pod Beta — Electronics & Gear",
      description: "Consumer electronics, audio, and wearable tech brands.",
      podLeadId: "emp-9",
    },
    {
      id: "pod-gamma",
      name: "Pod Gamma — Apparel & Lifestyle",
      description: "Home textiles, fashion, footwear, and lifestyle D2C brands.",
      podLeadId: "emp-17",
    },
    {
      id: "pod-delta",
      name: "Pod Delta — Nutrition & Home",
      description: "Supplements, wellness nutrition, and smart kitchen brands.",
      podLeadId: "emp-25",
    },
  ];

  const processes: Process[] = [
    {
      id: "proc-cs",
      code: "CS",
      name: "Customer Support",
      description: "Omnichannel ticket, chat, and voice customer care",
      color: "#2563eb",
    },
    {
      id: "proc-acc",
      code: "ACC",
      name: "Abandoned Cart Conversions",
      description: "Outbound WhatsApp/call checkout recovery",
      color: "#7c3aed",
    },
    {
      id: "proc-ret",
      code: "RET",
      name: "Retention",
      description: "Repeat order campaigns and subscription saves",
      color: "#059669",
    },
    {
      id: "proc-ndr",
      code: "NDR",
      name: "NDR Management",
      description: "Non-delivery report & RTO prevention",
      color: "#d97706",
    },
    {
      id: "proc-mkt",
      code: "MKT",
      name: "Marketplace Ops",
      description: "Amazon/Flipkart/Nykaa review & catalog escalations",
      color: "#db2777",
    },
  ];

  // 32 Employees across 4 Pods (8 per pod)
  const employees: Employee[] = [
    // Pod Alpha (emp-1 .. emp-8)
    {
      id: "emp-1",
      name: "Aarav Sharma",
      email: "aarav.sharma@cxops.io",
      podId: "pod-alpha",
      isPodLead: true,
      role: "Pod Lead & Float Specialist",
      skills: ["proc-cs", "proc-acc", "proc-ret", "proc-ndr", "proc-mkt"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-2",
      name: "Ananya Iyer",
      email: "ananya.iyer@cxops.io",
      podId: "pod-alpha",
      isPodLead: false,
      role: "Dedicated Brand Specialist",
      skills: ["proc-cs", "proc-acc", "proc-ndr"],
      preferredWeeklyOff: 2, // Tue preferred -> Mon-Sat brand prioritizes Sun off
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-3",
      name: "Kabir Malhotra",
      email: "kabir.malhotra@cxops.io",
      podId: "pod-alpha",
      isPodLead: false,
      role: "Dedicated Brand Specialist",
      skills: ["proc-cs", "proc-ret", "proc-ndr"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-4",
      name: "Meera Nair",
      email: "meera.nair@cxops.io",
      podId: "pod-alpha",
      isPodLead: false,
      role: "Multi-Brand Ops Specialist",
      skills: ["proc-cs", "proc-acc", "proc-mkt"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-5",
      name: "Devansh Patel",
      email: "devansh.patel@cxops.io",
      podId: "pod-alpha",
      isPodLead: false,
      role: "Senior CS Associate",
      skills: ["proc-cs", "proc-ret"],
      preferredWeeklyOff: 3,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-6",
      name: "Riya Deshmukh",
      email: "riya.deshmukh@cxops.io",
      podId: "pod-alpha",
      isPodLead: false,
      role: "Conversion Specialist",
      skills: ["proc-acc", "proc-ret"],
      preferredWeeklyOff: 4,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-7",
      name: "Siddharth Rao",
      email: "siddharth.rao@cxops.io",
      podId: "pod-alpha",
      isPodLead: false,
      role: "NDR & Logistics Specialist",
      skills: ["proc-ndr", "proc-cs"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-8",
      name: "Nandini Bose",
      email: "nandini.bose@cxops.io",
      podId: "pod-alpha",
      isPodLead: false,
      role: "Dedicated Brand Specialist",
      skills: ["proc-cs", "proc-acc", "proc-ret", "proc-ndr"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },

    // Pod Beta (emp-9 .. emp-16)
    {
      id: "emp-9",
      name: "Priya Nair",
      email: "priya.nair@cxops.io",
      podId: "pod-beta",
      isPodLead: true,
      role: "Pod Lead & Escalation Lead",
      skills: ["proc-cs", "proc-acc", "proc-ret", "proc-ndr", "proc-mkt"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-10",
      name: "Vikram Joshi",
      email: "vikram.joshi@cxops.io",
      podId: "pod-beta",
      isPodLead: false,
      role: "Technical CS Specialist",
      skills: ["proc-cs", "proc-ndr"],
      preferredWeeklyOff: 1,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-11",
      name: "Ishita Banerjee",
      email: "ishita.banerjee@cxops.io",
      podId: "pod-beta",
      isPodLead: false,
      role: "Technical CS Specialist",
      skills: ["proc-cs", "proc-acc"],
      preferredWeeklyOff: 4,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-12",
      name: "Arjun Menon",
      email: "arjun.menon@cxops.io",
      podId: "pod-beta",
      isPodLead: false,
      role: "Retention & NDR Specialist",
      skills: ["proc-ndr", "proc-ret", "proc-cs"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-13",
      name: "Tanvi Kapoor",
      email: "tanvi.kapoor@cxops.io",
      podId: "pod-beta",
      isPodLead: false,
      role: "Dedicated Brand Specialist",
      skills: ["proc-cs", "proc-acc", "proc-ndr"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-14",
      name: "Karanveer Singh",
      email: "karanveer.singh@cxops.io",
      podId: "pod-beta",
      isPodLead: false,
      role: "Dedicated Brand Specialist",
      skills: ["proc-cs", "proc-ret", "proc-mkt"],
      preferredWeeklyOff: 3, // Wed preferred -> Mon-Sat brand overrides
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-15",
      name: "Shruti Chawla",
      email: "shruti.chawla@cxops.io",
      podId: "pod-beta",
      isPodLead: false,
      role: "Dedicated Brand Specialist",
      skills: ["proc-cs", "proc-acc", "proc-ndr"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-16",
      name: "Nikhil Tiwari",
      email: "nikhil.tiwari@cxops.io",
      podId: "pod-beta",
      isPodLead: false,
      role: "Evening Shift & Backup Ops",
      skills: ["proc-cs", "proc-acc", "proc-ndr"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "FLEX",
      active: true,
    },

    // Pod Gamma (emp-17 .. emp-24)
    {
      id: "emp-17",
      name: "Rohan Verma",
      email: "rohan.verma@cxops.io",
      podId: "pod-gamma",
      isPodLead: true,
      role: "Pod Lead & Backup Ops",
      skills: ["proc-cs", "proc-acc", "proc-ret", "proc-ndr", "proc-mkt"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-18",
      name: "Aditi Saxena",
      email: "aditi.saxena@cxops.io",
      podId: "pod-gamma",
      isPodLead: false,
      role: "Senior CX Specialist",
      skills: ["proc-cs", "proc-ret"],
      preferredWeeklyOff: 2,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-19",
      name: "Harshvardhan Gupta",
      email: "harsh.gupta@cxops.io",
      podId: "pod-gamma",
      isPodLead: false,
      role: "ACC & NDR Associate",
      skills: ["proc-acc", "proc-ndr"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-20",
      name: "Pooja Hegde",
      email: "pooja.hegde@cxops.io",
      podId: "pod-gamma",
      isPodLead: false,
      role: "Dedicated Brand Specialist",
      skills: ["proc-cs", "proc-acc", "proc-ret"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-21",
      name: "Manish Dubey",
      email: "manish.dubey@cxops.io",
      podId: "pod-gamma",
      isPodLead: false,
      role: "Multi-Brand Specialist",
      skills: ["proc-cs", "proc-ndr", "proc-mkt"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-22",
      name: "Sanya Mirza",
      email: "sanya.mirza@cxops.io",
      podId: "pod-gamma",
      isPodLead: false,
      role: "Dedicated Brand Specialist",
      skills: ["proc-cs", "proc-acc", "proc-ndr", "proc-mkt"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-23",
      name: "Yashwant Kulkarni",
      email: "yashwant.k@cxops.io",
      podId: "pod-gamma",
      isPodLead: false,
      role: "Dedicated Brand Specialist",
      skills: ["proc-cs", "proc-ret", "proc-ndr"],
      preferredWeeklyOff: 5, // Fri preferred -> Mon-Sat brand overrides
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-24",
      name: "Divya Krishnan",
      email: "divya.krishnan@cxops.io",
      podId: "pod-gamma",
      isPodLead: false,
      role: "Float & Retention Specialist",
      skills: ["proc-cs", "proc-ret", "proc-acc"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "FLEX",
      active: true,
    },

    // Pod Delta (emp-25 .. emp-32)
    {
      id: "emp-25",
      name: "Sneha Kulkarni",
      email: "sneha.kulkarni@cxops.io",
      podId: "pod-delta",
      isPodLead: true,
      role: "Pod Lead & Ops Strategist",
      skills: ["proc-cs", "proc-acc", "proc-ret", "proc-ndr", "proc-mkt"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-26",
      name: "Pranav Reddy",
      email: "pranav.reddy@cxops.io",
      podId: "pod-delta",
      isPodLead: false,
      role: "Senior Nutrition CX",
      skills: ["proc-cs", "proc-acc", "proc-ret"],
      preferredWeeklyOff: 1,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-27",
      name: "Neha Agarwal",
      email: "neha.agarwal@cxops.io",
      podId: "pod-delta",
      isPodLead: false,
      role: "Nutrition CX & ACC",
      skills: ["proc-cs", "proc-acc", "proc-ndr"],
      preferredWeeklyOff: 4,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-28",
      name: "Raghavendra Rao",
      email: "raghav.rao@cxops.io",
      podId: "pod-delta",
      isPodLead: false,
      role: "Dedicated Brand Specialist",
      skills: ["proc-cs", "proc-ret", "proc-ndr"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-29",
      name: "Zoya Khan",
      email: "zoya.khan@cxops.io",
      podId: "pod-delta",
      isPodLead: false,
      role: "Dedicated Brand Specialist",
      skills: ["proc-cs", "proc-acc", "proc-mkt"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-30",
      name: "Gaurav Bhatt",
      email: "gaurav.bhatt@cxops.io",
      podId: "pod-delta",
      isPodLead: false,
      role: "Dedicated Brand Specialist",
      skills: ["proc-cs", "proc-ndr", "proc-ret"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-31",
      name: "Lavanya Subramanian",
      email: "lavanya.s@cxops.io",
      podId: "pod-delta",
      isPodLead: false,
      role: "Dedicated Brand Specialist",
      skills: ["proc-cs", "proc-acc", "proc-ndr"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "DAY",
      active: true,
    },
    {
      id: "emp-32",
      name: "Tarun Gill",
      email: "tarun.gill@cxops.io",
      podId: "pod-delta",
      isPodLead: false,
      role: "Float & NDR Specialist",
      skills: ["proc-cs", "proc-acc", "proc-ndr", "proc-ret"],
      preferredWeeklyOff: 0,
      maxWeeklyWorkingDays: 6,
      shiftPreference: "FLEX",
      active: true,
    },
  ];

  // 20 Brands: 16 SINGLE_RESOURCE (80%) + 4 MULTI_EMPLOYEE (20%)
  const brands: Brand[] = [
    // Pod Alpha (5 brands: 4 single, 1 multi-3)
    { id: "brand-1", name: "Kaya Skin Rituals", category: "Skincare", podId: "pod-alpha", staffingModel: "SINGLE_RESOURCE" },
    { id: "brand-2", name: "VedaGlow Oils", category: "Haircare", podId: "pod-alpha", staffingModel: "SINGLE_RESOURCE" },
    { id: "brand-3", name: "PurePetal Cosmetics", category: "Makeup", podId: "pod-alpha", staffingModel: "SINGLE_RESOURCE" },
    { id: "brand-4", name: "ScentCraft Studio", category: "Fragrance", podId: "pod-alpha", staffingModel: "SINGLE_RESOURCE" },
    { id: "brand-5", name: "Aura Botanics", category: "Luxury Wellness", podId: "pod-alpha", staffingModel: "MULTI_EMPLOYEE" },

    // Pod Beta (5 brands: 4 single, 1 multi-3)
    { id: "brand-6", name: "VoltGear Audio", category: "Audio Tech", podId: "pod-beta", staffingModel: "MULTI_EMPLOYEE" },
    { id: "brand-7", name: "PulseFit Bands", category: "Wearables", podId: "pod-beta", staffingModel: "SINGLE_RESOURCE" },
    { id: "brand-8", name: "LumenDesk Smart", category: "Workspace Tech", podId: "pod-beta", staffingModel: "SINGLE_RESOURCE" },
    { id: "brand-9", name: "ChargeHub Pro", category: "Accessories", podId: "pod-beta", staffingModel: "SINGLE_RESOURCE" },
    { id: "brand-10", name: "SnapCam Mini", category: "Gadgets", podId: "pod-beta", staffingModel: "SINGLE_RESOURCE" },

    // Pod Gamma (5 brands: 4 single, 1 multi-2)
    { id: "brand-11", name: "Loom & Linen Co.", category: "Home Textiles", podId: "pod-gamma", staffingModel: "MULTI_EMPLOYEE" },
    { id: "brand-12", name: "UrbanStride Shoes", category: "Footwear", podId: "pod-gamma", staffingModel: "SINGLE_RESOURCE" },
    { id: "brand-13", name: "ThreadCraft Denim", category: "Apparel", podId: "pod-gamma", staffingModel: "SINGLE_RESOURCE" },
    { id: "brand-14", name: "NomadPack Bags", category: "Travel Gear", podId: "pod-gamma", staffingModel: "SINGLE_RESOURCE" },
    { id: "brand-15", name: "CraftBreeze Decor", category: "Home Decor", podId: "pod-gamma", staffingModel: "SINGLE_RESOURCE" },

    // Pod Delta (5 brands: 4 single, 1 multi-2)
    { id: "brand-16", name: "PeakFuel Nutrition", category: "Sports Nutrition", podId: "pod-delta", staffingModel: "MULTI_EMPLOYEE" },
    { id: "brand-17", name: "GreenSip Matcha", category: "Beverages", podId: "pod-delta", staffingModel: "SINGLE_RESOURCE" },
    { id: "brand-18", name: "ChefCopper Kitchen", category: "Cookware", podId: "pod-delta", staffingModel: "SINGLE_RESOURCE" },
    { id: "brand-19", name: "SleepWell Gummies", category: "Supplements", podId: "pod-delta", staffingModel: "SINGLE_RESOURCE" },
    { id: "brand-20", name: "EarthBowl Organics", category: "Pantry Foods", podId: "pod-delta", staffingModel: "SINGLE_RESOURCE" },
  ];

  // Brand-Process Operating Rules (demonstrating 365_DAYS, EXCEPT_HOLIDAYS, EXCEPT_SUNDAYS_AND_HOLIDAYS, WEEKDAYS_ONLY)
  const brandProcessConfigs: BrandProcessConfig[] = [
    // Brand 1: Kaya Skin Rituals (Single-resource, Mon-Sat)
    { id: "cfg-1", brandId: "brand-1", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-2", brandId: "brand-1", processId: "proc-acc", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-3", brandId: "brand-1", processId: "proc-ndr", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },

    // Brand 2: VedaGlow Oils (Single-resource, 365-day CS with backup + Mon-Sat RET)
    { id: "cfg-4", brandId: "brand-2", processId: "proc-cs", calendarType: "365_DAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-5", brandId: "brand-2", processId: "proc-ret", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },

    // Brand 3 & 4: Multi-brand managed by emp-4 (Mon-Sat & Weekdays)
    { id: "cfg-6", brandId: "brand-3", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-7", brandId: "brand-3", processId: "proc-acc", calendarType: "WEEKDAYS_ONLY", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-8", brandId: "brand-4", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-9", brandId: "brand-4", processId: "proc-mkt", calendarType: "WEEKDAYS_ONLY", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },

    // Brand 5: Aura Botanics (MULTI 3 employees, separate processes & varied calendars!)
    { id: "cfg-10", brandId: "brand-5", processId: "proc-cs", calendarType: "365_DAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-11", brandId: "brand-5", processId: "proc-acc", calendarType: "EXCEPT_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-12", brandId: "brand-5", processId: "proc-ndr", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },

    // Brand 6: VoltGear Audio (MULTI 3 employees: CS shared min 2 weekdays / 1 Sunday; NDR+RET Mon-Sat)
    { id: "cfg-13", brandId: "brand-6", processId: "proc-cs", calendarType: "365_DAYS", minStaffRequired: 2, sundayMinStaff: 1, shiftType: "DAY", active: true },
    { id: "cfg-14", brandId: "brand-6", processId: "proc-ndr", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-15", brandId: "brand-6", processId: "proc-ret", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },

    // Brand 7-10 (Pod Beta Single-resource)
    { id: "cfg-16", brandId: "brand-7", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-17", brandId: "brand-7", processId: "proc-acc", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-18", brandId: "brand-8", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-19", brandId: "brand-8", processId: "proc-ret", calendarType: "WEEKDAYS_ONLY", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-20", brandId: "brand-9", processId: "proc-cs", calendarType: "EXCEPT_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-21", brandId: "brand-9", processId: "proc-ndr", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-22", brandId: "brand-10", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },

    // Brand 11: Loom & Linen Co. (MULTI 2 employees, split processes)
    { id: "cfg-23", brandId: "brand-11", processId: "proc-cs", calendarType: "EXCEPT_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-24", brandId: "brand-11", processId: "proc-ret", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-25", brandId: "brand-11", processId: "proc-acc", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-26", brandId: "brand-11", processId: "proc-ndr", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },

    // Brand 12-15 (Pod Gamma Single-resource)
    { id: "cfg-27", brandId: "brand-12", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-28", brandId: "brand-12", processId: "proc-acc", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-29", brandId: "brand-13", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-30", brandId: "brand-13", processId: "proc-ndr", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-31", brandId: "brand-14", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-32", brandId: "brand-14", processId: "proc-mkt", calendarType: "WEEKDAYS_ONLY", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-33", brandId: "brand-15", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-34", brandId: "brand-15", processId: "proc-ret", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },

    // Brand 16: PeakFuel Nutrition (MULTI 2 employees, overlapping shared CS + ACC)
    { id: "cfg-35", brandId: "brand-16", processId: "proc-cs", calendarType: "365_DAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-36", brandId: "brand-16", processId: "proc-acc", calendarType: "EXCEPT_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },

    // Brand 17-20 (Pod Delta Single-resource)
    { id: "cfg-37", brandId: "brand-17", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-38", brandId: "brand-17", processId: "proc-ret", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-39", brandId: "brand-18", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-40", brandId: "brand-18", processId: "proc-acc", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-41", brandId: "brand-19", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-42", brandId: "brand-19", processId: "proc-ndr", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-43", brandId: "brand-20", processId: "proc-cs", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
    { id: "cfg-44", brandId: "brand-20", processId: "proc-acc", calendarType: "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true },
  ];

  // Assignments matching the 80/20 staffing pattern + multi-brand + backup roles
  const assignments: Assignment[] = [
    // Brand 1 (Single: emp-2)
    { id: "asg-1", employeeId: "emp-2", brandId: "brand-1", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-2", employeeId: "emp-2", brandId: "brand-1", processId: "proc-acc", allocationType: "DEDICATED", active: true },
    { id: "asg-3", employeeId: "emp-2", brandId: "brand-1", processId: "proc-ndr", allocationType: "DEDICATED", active: true },

    // Brand 2 (Single: emp-3 + Backup: emp-8 for 365-day CS weekly offs)
    { id: "asg-4", employeeId: "emp-3", brandId: "brand-2", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-5", employeeId: "emp-3", brandId: "brand-2", processId: "proc-ret", allocationType: "DEDICATED", active: true },
    { id: "asg-6", employeeId: "emp-8", brandId: "brand-2", processId: "proc-cs", allocationType: "BACKUP", active: true },

    // Brand 3 & Brand 4 (Multi-brand dedicated: emp-4 handles both!)
    { id: "asg-7", employeeId: "emp-4", brandId: "brand-3", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-8", employeeId: "emp-4", brandId: "brand-3", processId: "proc-acc", allocationType: "DEDICATED", active: true },
    { id: "asg-9", employeeId: "emp-4", brandId: "brand-4", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-10", employeeId: "emp-4", brandId: "brand-4", processId: "proc-mkt", allocationType: "DEDICATED", active: true },

    // Brand 5: Aura Botanics (Multi 3 employees: emp-5 CS, emp-6 ACC, emp-7 NDR; emp-1 backup on CS)
    { id: "asg-11", employeeId: "emp-5", brandId: "brand-5", processId: "proc-cs", allocationType: "PRIMARY", active: true },
    { id: "asg-12", employeeId: "emp-1", brandId: "brand-5", processId: "proc-cs", allocationType: "BACKUP", active: true },
    { id: "asg-13", employeeId: "emp-6", brandId: "brand-5", processId: "proc-acc", allocationType: "PRIMARY", active: true },
    { id: "asg-14", employeeId: "emp-7", brandId: "brand-5", processId: "proc-ndr", allocationType: "PRIMARY", active: true },

    // Brand 6: VoltGear Audio (Multi 3 employees: emp-10 & emp-11 share CS; emp-12 handles NDR & RET)
    { id: "asg-15", employeeId: "emp-10", brandId: "brand-6", processId: "proc-cs", allocationType: "SHARED", active: true },
    { id: "asg-16", employeeId: "emp-11", brandId: "brand-6", processId: "proc-cs", allocationType: "SHARED", active: true },
    { id: "asg-17", employeeId: "emp-12", brandId: "brand-6", processId: "proc-ndr", allocationType: "PRIMARY", active: true },
    { id: "asg-18", employeeId: "emp-12", brandId: "brand-6", processId: "proc-ret", allocationType: "PRIMARY", active: true },

    // Brand 7 (Single: emp-13)
    { id: "asg-19", employeeId: "emp-13", brandId: "brand-7", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-20", employeeId: "emp-13", brandId: "brand-7", processId: "proc-acc", allocationType: "DEDICATED", active: true },

    // Brand 8 (Single: emp-14)
    { id: "asg-21", employeeId: "emp-14", brandId: "brand-8", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-22", employeeId: "emp-14", brandId: "brand-8", processId: "proc-ret", allocationType: "DEDICATED", active: true },

    // Brand 9 (Single: emp-15 + Backup: emp-16 on CS)
    { id: "asg-23", employeeId: "emp-15", brandId: "brand-9", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-24", employeeId: "emp-15", brandId: "brand-9", processId: "proc-ndr", allocationType: "DEDICATED", active: true },
    { id: "asg-25", employeeId: "emp-16", brandId: "brand-9", processId: "proc-cs", allocationType: "BACKUP", active: true },

    // Brand 10 (Single: emp-16)
    { id: "asg-26", employeeId: "emp-16", brandId: "brand-10", processId: "proc-cs", allocationType: "DEDICATED", active: true },

    // Brand 11: Loom & Linen Co. (Multi 2 employees: emp-18 CS+RET, emp-19 ACC+NDR; emp-17 backup on CS)
    { id: "asg-27", employeeId: "emp-18", brandId: "brand-11", processId: "proc-cs", allocationType: "PRIMARY", active: true },
    { id: "asg-28", employeeId: "emp-18", brandId: "brand-11", processId: "proc-ret", allocationType: "PRIMARY", active: true },
    { id: "asg-29", employeeId: "emp-19", brandId: "brand-11", processId: "proc-acc", allocationType: "PRIMARY", active: true },
    { id: "asg-30", employeeId: "emp-19", brandId: "brand-11", processId: "proc-ndr", allocationType: "PRIMARY", active: true },
    { id: "asg-31", employeeId: "emp-17", brandId: "brand-11", processId: "proc-cs", allocationType: "BACKUP", active: true },

    // Brand 12 (Single: emp-20)
    { id: "asg-32", employeeId: "emp-20", brandId: "brand-12", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-33", employeeId: "emp-20", brandId: "brand-12", processId: "proc-acc", allocationType: "DEDICATED", active: true },

    // Brand 13 & Brand 14 (Multi-brand dedicated: emp-21 handles Brand 13 + Brand 14 MKT, emp-22 handles Brand 14 CS? Wait: keep Brand 13 & 14 clearly single-resource!)
    // Let's keep Brand 13 -> emp-21, Brand 14 -> emp-22, Brand 15 -> emp-23 (and emp-24 handles Brand 15 RET? No, single resource -> emp-23 handles all of Brand 15)
    { id: "asg-34", employeeId: "emp-21", brandId: "brand-13", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-35", employeeId: "emp-21", brandId: "brand-13", processId: "proc-ndr", allocationType: "DEDICATED", active: true },
    { id: "asg-36", employeeId: "emp-22", brandId: "brand-14", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-37", employeeId: "emp-22", brandId: "brand-14", processId: "proc-mkt", allocationType: "DEDICATED", active: true },
    { id: "asg-38", employeeId: "emp-23", brandId: "brand-15", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-39", employeeId: "emp-23", brandId: "brand-15", processId: "proc-ret", allocationType: "DEDICATED", active: true },

    // Brand 16: PeakFuel Nutrition (Multi 2 employees sharing CS & ACC)
    { id: "asg-40", employeeId: "emp-26", brandId: "brand-16", processId: "proc-cs", allocationType: "SHARED", active: true },
    { id: "asg-41", employeeId: "emp-26", brandId: "brand-16", processId: "proc-acc", allocationType: "SHARED", active: true },
    { id: "asg-42", employeeId: "emp-27", brandId: "brand-16", processId: "proc-cs", allocationType: "SHARED", active: true },
    { id: "asg-43", employeeId: "emp-27", brandId: "brand-16", processId: "proc-acc", allocationType: "SHARED", active: true },

    // Brand 17..20 (Pod Delta Single-resource)
    { id: "asg-44", employeeId: "emp-28", brandId: "brand-17", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-45", employeeId: "emp-28", brandId: "brand-17", processId: "proc-ret", allocationType: "DEDICATED", active: true },
    { id: "asg-46", employeeId: "emp-29", brandId: "brand-18", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-47", employeeId: "emp-29", brandId: "brand-18", processId: "proc-acc", allocationType: "DEDICATED", active: true },
    { id: "asg-48", employeeId: "emp-30", brandId: "brand-19", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-49", employeeId: "emp-30", brandId: "brand-19", processId: "proc-ndr", allocationType: "DEDICATED", active: true },
    { id: "asg-50", employeeId: "emp-31", brandId: "brand-20", processId: "proc-cs", allocationType: "DEDICATED", active: true },
    { id: "asg-51", employeeId: "emp-31", brandId: "brand-20", processId: "proc-acc", allocationType: "DEDICATED", active: true },
  ];

  const publicHolidays: PublicHoliday[] = [
    {
      id: "hol-1",
      date: "2026-12-25",
      name: "Christmas Day",
      scope: "NATIONAL",
    },
    {
      id: "hol-2",
      date: "2027-01-01",
      name: "New Year's Day",
      scope: "NATIONAL",
    },
    {
      id: "hol-3",
      date: "2027-01-26",
      name: "Republic Day",
      scope: "NATIONAL",
    },
  ];

  const availabilityEvents: AvailabilityEvent[] = [
    {
      id: "avail-1",
      employeeId: "emp-2",
      startDate: "2026-12-18",
      endDate: "2026-12-19",
      type: "APPROVED_COMP_OFF",
      reason: "Comp-off for November Black Friday weekend surge",
    },
    {
      id: "avail-2",
      employeeId: "emp-10",
      startDate: "2026-12-15",
      endDate: "2026-12-16",
      type: "PLANNED_LEAVE",
      reason: "Family function (pre-approved)",
    },
    {
      id: "avail-3",
      employeeId: "emp-26",
      startDate: "2026-12-22",
      endDate: "2026-12-23",
      type: "PLANNED_LEAVE",
      reason: "Year-end travel",
    },
  ];

  const baseState: AppDatabaseState = {
    pods,
    employees,
    processes,
    brands,
    brandProcessConfigs,
    assignments,
    publicHolidays,
    availabilityEvents,
    rosters: {},
    workforcePolicy: { ...DEFAULT_WORKFORCE_POLICY },
    rosterVersions: [],
    auditLogs: [],
    rosterApprovals: {},
  };

  // Pre-generate the initial month's roster so evaluators land on a complete, live dataset
  baseState.rosters[DEFAULT_MONTH] = generateMonthlyRoster(
    baseState,
    DEFAULT_MONTH,
    { preserveManualOverrides: false, autoAssignBackups: false }
  );

  // Keep the initial seeded roster as the first restorable version.
  return recordRosterVersion(
    baseState,
    baseState.rosters[DEFAULT_MONTH],
    "System",
    "INITIAL-SEED",
    `Initial sample roster for ${DEFAULT_MONTH}.`
  );
}
