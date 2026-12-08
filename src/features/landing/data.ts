import type { RouteKey } from "../../types/models";
import { assetUrl } from "../../utils/assetUrl";

export interface NavItem {
  label: string;
  section: string;
}

export const navItems: NavItem[] = [
  { label: "Bối cảnh & BABOK", section: "context" },
  { label: "Hành trình", section: "journey" },
  { label: "Kịch bản đa miền", section: "scenario" },
  { label: "Không gian làm việc", section: "workspaces" },
];

export interface ContextTheme {
  index: string;
  title: string;
  tabLabel?: string;
  tagline?: string;
  badge?: string;
  body: string;
  image: string;
  imageAlt: string;
  imageRatio: string;
  linkLabel?: string;
  route?: RouteKey;
  tags?: string[];
  stats?: { label: string; value: string }[];
  comparison?: {
    traditional: string;
    baves: string;
  };
  personas?: {
    name: string;
    role: string;
    quote: string;
    badge: string;
  }[];
  rubricItems?: {
    title: string;
    desc: string;
    weight: string;
  }[];
}

export const contextThemes: ContextTheme[] = [
  {
    index: "01",
    title: "Khoảng cách lý thuyết BABOK®",
    tabLabel: "01 · Khoảng cách lý thuyết",
    tagline: "Thu hẹp khoảng cách từ sách vở đến thực tế phòng họp",
    badge: "Đột phá phương pháp",
    body: "Học viên nắm vững kỹ thuật khơi gợi theo chuẩn BABOK® v3 nhưng thiếu môi trường thực hành tương tác. BA-VES mang đến doanh nghiệp ảo phản ứng linh hoạt thay cho bài tập tình huống tĩnh.",
    image: assetUrl("/images/landing/theme-stakeholders.webp"),
    imageAlt: "Học viên phân tích yêu cầu với các bên liên quan",
    imageRatio: "aspect-[4/3]",
    tags: ["Khơi gợi tương tác", "Phản biện thời gian thực", "Xử lý dữ liệu nhiễu"],
    stats: [
      { label: "Mô hình tương tác", value: "Đa tác tử AI" },
      { label: "Khung tham chiếu", value: "BABOK® v3" },
    ],
    comparison: {
      traditional:
        "Tình huống tĩnh trên giấy, dữ liệu dọn sẵn hoàn chỉnh, thiếu áp lực thực tế và không có phản hồi tương tác ngược từ các bên liên quan.",
      baves:
        "Doanh nghiệp ảo đa tác tử AI phản ứng linh hoạt theo ngữ cảnh; mỗi bên liên quan có lập trường riêng, nắm giữ tri thức ẩn và chịu tác động từ biến động nghiệp vụ.",
    },
  },
  {
    index: "02",
    title: "Bên liên quan đa chiều & Xung đột",
    tabLabel: "02 · Tác tử & Xung đột",
    tagline: "Mô phỏng áp lực quyền lợi và thông tin bất đối xứng",
    badge: "Tác tử AI Đa vai trò",
    body: "Mô phỏng các tác tử AI đa vai trò với tính cách, thông tin ẩn và mục tiêu mâu thuẫn trên các lĩnh vực trọng tâm của hệ thống: Bán lẻ, Chuỗi cung ứng và Tài chính.",
    image: assetUrl("/images/landing/theme-evidence.webp"),
    imageAlt: "Phân tích bằng chứng và mâu thuẫn yêu cầu",
    imageRatio: "aspect-[4/3]",
    tags: ["Xung đột lợi ích", "Thông tin phân mảnh", "Đa miền nghiệp vụ"],
    stats: [
      { label: "Miền nghiệp vụ", value: "Bán lẻ · SCM · Tài chính" },
      { label: "Kiến trúc mô phỏng", value: "Multi-Agent AI" },
    ],
    personas: [
      {
        name: "Khối Vận hành",
        role: "Giám đốc Vận hành (COO)",
        quote:
          "Hệ thống mới phải rút ngắn đáng kể thời gian xử lý tại kho và điểm bán, nhưng tuyệt đối không làm gián đoạn luồng đơn hàng hiện tại.",
        badge: "Ưu tiên tốc độ",
      },
      {
        name: "Khối Tài chính",
        role: "Giám đốc Tài chính (CFO)",
        quote:
          "Ngân sách đầu tư đang bị siết chặt. Mọi đề xuất tính năng đều phải chứng minh rõ hiệu quả chi phí và khả năng kiểm soát thất thoát.",
        badge: "Kiểm soát chi phí",
      },
      {
        name: "Khối Pháp chế",
        role: "Trưởng phòng Tuân thủ",
        quote:
          "Mọi luồng dữ liệu khách hàng, định danh và nhật ký vận hành đều phải đáp ứng đầy đủ quy định bảo mật và truy vết kiểm toán.",
        badge: "Kiểm soát rủi ro",
      },
    ],
  },
  {
    index: "03",
    title: "Đánh giá Rubric & Chuyên gia thẩm định",
    tabLabel: "03 · Rubric & Thẩm định",
    tagline: "Minh bạch hóa năng lực dựa trên bằng chứng xác thực",
    badge: "Đánh giá đa tầng",
    body: "Chấm điểm tự động bằng AI đối chiếu với bộ Rubric gắn chuẩn BABOK® v3, kết hợp Chuyên gia BA và Giảng viên rà soát hồ sơ, hiệu chuẩn điểm và cố vấn 1-1.",
    image: assetUrl("/images/landing/theme-operations.webp"),
    imageAlt: "Đánh giá năng lực và phản hồi chuyên gia",
    imageRatio: "aspect-[4/3]",
    linkLabel: "Tải BA-VES Desktop (Windows)",
    route: "download",
    tags: ["Đối soát bằng chứng", "Hiệu chuẩn chuyên gia", "Cố vấn 1-1"],
    stats: [
      { label: "Tiêu chí đánh giá", value: "Rubric theo kịch bản" },
      { label: "Cơ chế thẩm định", value: "AI + Chuyên gia" },
    ],
    rubricItems: [
      {
        title: "Kỹ năng Khơi gợi & Khai thác thông tin",
        desc: "Chiều sâu câu hỏi phỏng vấn, khả năng phát hiện tri thức ẩn từ tác tử AI và xác thực yêu cầu.",
        weight: "Khơi gợi",
      },
      {
        title: "Cấu trúc hóa Hồ sơ Nghiệp vụ (BAP / BRD / User Stories)",
        desc: "Tính đầy đủ, mạch lạc, khả năng truy vết yêu cầu và mức độ bám sát chuẩn BABOK® v3.",
        weight: "Hồ sơ BA",
      },
      {
        title: "Xử lý Biến động & Giải quyết Xung đột",
        desc: "Khả năng phân tích tác động và đàm phán phương án khả thi khi phát sinh sự cố vận hành hoặc đổi phạm vi.",
        weight: "Ứng biến",
      },
    ],
  },
];

export interface BabokArea {
  id: string;
  code: string;
  nameVi: string;
  nameEn: string;
  description: string;
  shortDesc?: string;
  tasks: string[];
  deliverables: string;
  iconName: string;
  badge: string;
  image?: string;
  tags?: string[];
}

export const babokKnowledgeAreas: BabokArea[] = [
  {
    id: "bapm",
    code: "KA-01",
    nameVi: "Lập kế hoạch & Giám sát BA",
    nameEn: "Business Analysis Planning & Monitoring",
    description:
      "Tổ chức và điều phối toàn bộ nỗ lực phân tích nghiệp vụ, xác định các bên liên quan và quy trình quản trị thông tin.",
    shortDesc:
      "Tổ chức nỗ lực phân tích, thiết lập quy trình quản trị và ma trận các bên liên quan (RACI).",
    tasks: [
      "Lập kế hoạch tiếp cận phân tích",
      "Phân tích ma trận các bên liên quan (RACI)",
      "Quản trị thông tin và tiêu chí theo dõi",
    ],
    deliverables: "Kế hoạch BA (BAP) & Ma trận Stakeholders",
    iconName: "Compass",
    badge: "Khởi tạo & Quản trị",
    image: assetUrl("/images/landing/journey-receive.webp"),
    tags: ["Ma trận RACI", "Kế hoạch tiếp cận", "Quản trị thông tin"],
  },
  {
    id: "ec",
    code: "KA-02",
    nameVi: "Khơi gợi & Cộng tác",
    nameEn: "Elicitation & Collaboration",
    description:
      "Khai thác thông tin tiềm ẩn từ các bên liên quan, xác nhận kết quả khơi gợi và duy trì sự phối hợp thông suốt.",
    shortDesc:
      "Phỏng vấn tác tử AI đa vai trò, khai thác thông tin ẩn và ghi nhận bằng chứng xác thực.",
    tasks: [
      "Chuẩn bị kịch bản phỏng vấn tác tử AI",
      "Tiến hành khơi gợi đa vai trò",
      "Xác nhận kết quả & lưu vết bằng chứng",
    ],
    deliverables: "Nhật ký phỏng vấn & Bằng chứng xác thực",
    iconName: "MessagesSquare",
    badge: "Tương tác thực chiến",
    image: assetUrl("/images/landing/journey-elicit.webp"),
    tags: ["Phỏng vấn AI tác tử", "Khơi gợi đa vai trò", "Lưu vết bằng chứng"],
  },
  {
    id: "rlcm",
    code: "KA-03",
    nameVi: "Quản lý vòng đời yêu cầu",
    nameEn: "Requirements Life Cycle Management",
    description:
      "Quản lý và duy trì tính nhất quán của yêu cầu từ lúc khởi tạo đến khi hoàn thiện, xử lý thay đổi và đảm bảo truy vết.",
    shortDesc:
      "Thiết lập ma trận truy vết (RTM), kiểm soát biến động thay đổi và ưu tiên hóa yêu cầu.",
    tasks: [
      "Thiết lập ma trận truy vết (RTM)",
      "Đánh giá tác động khi phát sinh sự kiện thay đổi",
      "Ưu tiên hóa danh mục yêu cầu nghiệp vụ",
    ],
    deliverables: "Ma trận truy vết (RTM) & Yêu cầu ưu tiên",
    iconName: "Layers",
    badge: "Kiểm soát biến động",
    image: assetUrl("/images/landing/journey-analyze.webp"),
    tags: ["Ma trận RTM", "Đánh giá thay đổi", "Ưu tiên yêu cầu"],
  },
  {
    id: "sa",
    code: "KA-04",
    nameVi: "Phân tích chiến lược",
    nameEn: "Strategy Analysis",
    description:
      "Xác định nhu cầu nghiệp vụ, định hình hiện trạng (AS-IS), mục tiêu tương lai (TO-BE) và đánh giá rủi ro chuyển đổi.",
    shortDesc:
      "Định vị bài toán kinh doanh, phân tích khoảng cách AS-IS/TO-BE và đề xuất định hướng giải pháp.",
    tasks: [
      "Phân tích hiện trạng & điểm nghẽn vận hành",
      "Xác định phạm vi & trạng thái mục tiêu",
      "Đánh giá rủi ro & đề xuất chiến lược triển khai",
    ],
    deliverables: "Phân tích hiện trạng & Đề xuất giải pháp",
    iconName: "Target",
    badge: "Định vị bài toán",
    image: assetUrl("/images/landing/journey-respond.webp"),
    tags: ["AS-IS / TO-BE", "Đánh giá rủi ro", "Định hướng giải pháp"],
  },
  {
    id: "radd",
    code: "KA-05",
    nameVi: "Phân tích yêu cầu & Định nghĩa thiết kế",
    nameEn: "Requirements Analysis & Design Definition",
    description:
      "Cấu trúc và mô hình hóa yêu cầu, xây dựng đặc tả chi tiết đáp ứng mục tiêu doanh nghiệp.",
    shortDesc:
      "Mô hình hóa quy trình, viết User Stories kèm tiêu chí chấp nhận và chuẩn hóa bộ hồ sơ BRD/SRS.",
    tasks: [
      "Mô hình hóa quy trình & ca sử dụng",
      "Viết User Stories & Tiêu chí chấp nhận",
      "Xác thực và hoàn thiện tài liệu đặc tả",
    ],
    deliverables: "Hồ sơ BRD/SRS, User Stories, Use Case",
    iconName: "FileCheck",
    badge: "Chuẩn hóa tài liệu",
    image: assetUrl("/images/landing/journey-deliver.webp"),
    tags: ["Đặc tả BRD/SRS", "User Stories & AC", "Xác thực yêu cầu"],
  },
  {
    id: "se",
    code: "KA-06",
    nameVi: "Đánh giá giải pháp",
    nameEn: "Solution Evaluation",
    description:
      "Đánh giá mức độ đáp ứng mục tiêu của giải pháp đề xuất, nhận diện rào cản vận hành và đề xuất cải tiến.",
    shortDesc:
      "Đánh giá tính khả thi của giải pháp, nhận diện hạn chế tổ chức – công nghệ và khuyến nghị tối ưu.",
    tasks: [
      "Đối chiếu giải pháp với mục tiêu nghiệp vụ",
      "Phân tích rào cản tổ chức & công nghệ",
      "Đề xuất khuyến nghị tối ưu hóa giá trị",
    ],
    deliverables: "Báo cáo đánh giá giải pháp & Khuyến nghị",
    iconName: "Award",
    badge: "Đo lường giá trị",
    image: assetUrl("/images/landing/theme-evidence.webp"),
    tags: ["Tính khả thi", "Rào cản triển khai", "Khuyến nghị tối ưu"],
  },
];

export const whyPrinciples = [
  {
    index: "01",
    text: "Tác tử AI đa vai trò (Multi-Agent) mang tính cách, lập trường và tri thức ẩn riêng biệt.",
  },
  {
    index: "02",
    text: "Sự kiện kịch bản động phát sinh giữa phiên (sự cố vận hành, đổi quy định, siết ngân sách) thử thách khả năng ứng biến.",
  },
  {
    index: "03",
    text: "Soạn thảo & nộp hồ sơ BA chuẩn hóa (BAP, BRD/SRS, User Stories, RTM) gắn liền bằng chứng phỏng vấn.",
  },
  {
    index: "04",
    text: "Đánh giá AI theo Rubric chuẩn BABOK® kết hợp Chuyên gia BA thẩm định, Giảng viên theo dõi và cố vấn 1-1.",
  },
];

export interface JourneyStep {
  index: string;
  label: string;
  title: string;
  body: string;
  image: string;
  imageAlt: string;
  babokArea?: string;
  keyOutcome?: string;
  icon?: string;
}

export const journeySteps: JourneyStep[] = [
  {
    index: "01",
    label: "Tiếp nhận",
    title: "Chọn miền nghiệp vụ & Tiếp nhận bối cảnh",
    body: "Chọn kịch bản theo lĩnh vực (Bán lẻ, Chuỗi cung ứng, Tài chính) và tiếp nhận bản tóm tắt bối cảnh, ràng buộc dự án cùng danh sách các bên liên quan.",
    image: assetUrl("/images/landing/journey-receive.webp"),
    imageAlt: "Tiếp nhận hồ sơ dự án",
    babokArea: "Planning & Strategy",
    keyOutcome: "Bối cảnh doanh nghiệp & Kế hoạch tiếp cận BA",
    icon: "FileText",
  },
  {
    index: "02",
    label: "Khơi gợi",
    title: "Phỏng vấn các tác tử AI đa vai trò",
    body: "Đối thoại trực tiếp với các bên liên quan AI có lập trường khác biệt, khai thác thông tin ẩn và làm rõ các điểm nghẽn nghiệp vụ.",
    image: assetUrl("/images/landing/journey-elicit.webp"),
    imageAlt: "Phỏng vấn tác tử AI",
    babokArea: "Elicitation & Collaboration",
    keyOutcome: "Nhật ký phỏng vấn & Bằng chứng xác thực",
    icon: "MessagesSquare",
  },
  {
    index: "03",
    label: "Phân tích",
    title: "Ứng phó sự kiện biến động & Review từng Sprint",
    body: "Xử lý các sự kiện bất ngờ phát sinh giữa phiên mô phỏng, rà soát dẫn chứng phỏng vấn và nhận phản hồi AI sau mỗi Sprint để hoàn thiện yêu cầu.",
    image: assetUrl("/images/landing/journey-analyze.webp"),
    imageAlt: "Phân tích biến động và xung đột",
    babokArea: "Requirements Life Cycle",
    keyOutcome: "Danh mục yêu cầu & Phân tích xung đột nghiệp vụ",
    icon: "Zap",
  },
  {
    index: "04",
    label: "Soạn thảo",
    title: "Hoàn thiện & Nộp hồ sơ tài liệu BA",
    body: "Soạn thảo trực tiếp trên trình biên tập tài liệu tích hợp để hoàn thiện bộ hồ sơ BAP, BRD/SRS, User Stories và nộp theo từng hạng mục yêu cầu.",
    image: assetUrl("/images/landing/journey-respond.webp"),
    imageAlt: "Soạn thảo tài liệu phân tích nghiệp vụ",
    babokArea: "Requirements Analysis & Design",
    keyOutcome: "Bộ tài liệu BA chuẩn hóa đã nộp bài",
    icon: "FileCheck",
  },
  {
    index: "05",
    label: "Đánh giá",
    title: "Đánh giá Radar BABOK®, Hiệu chuẩn & Cố vấn 1-1",
    body: "Xem biểu đồ Radar 6 vùng tri thức BABOK® v3, Ma trận hiệu chuẩn điểm AI vs Chuyên gia, đặt lịch cố vấn 1-1 và xuất báo cáo debrief PDF A4.",
    image: assetUrl("/images/landing/journey-deliver.webp"),
    imageAlt: "Đánh giá Rubric và phản hồi chuyên gia",
    babokArea: "Solution Evaluation",
    keyOutcome: "Kết quả Rubric, Hồ sơ năng lực & Phản hồi chuyên gia",
    icon: "Award",
  },
];

export const scenarioFacts = {
  heading: "AquaCold · Vận hành Kho Lạnh & Chuỗi Cung Ứng",
  tagline:
    "Khảo sát hệ thống kho lạnh đa điểm, kiểm soát nhiệt độ theo thời gian thực và giải quyết xung đột vận hành – chi phí – tuân thủ.",
  code: "SCM-001",
  company: "AquaCold Logistics",
} as const;

export const scenarioChallenges = [
  {
    label: "Kiểm soát chất lượng chuỗi lạnh vs. Tốc độ tiếp nhận",
    detail:
      "Rút ngắn thời gian chờ kiểm đếm tại cửa kho để hạn chế sai lệch nhiệt độ và đảm bảo tiêu chuẩn bảo quản hàng nhạy cảm.",
  },
  {
    label: "Tự động hóa quy trình nhập/xuất & Cross-docking",
    detail:
      "Đồng bộ dữ liệu giữa trung tâm phân phối và đội xe lạnh nhằm giảm thao tác thủ công và sai sót kiểm kê.",
  },
  {
    label: "Minh bạch trách nhiệm khi phát sinh sự cố",
    detail:
      "Thiết lập cơ chế giám sát và lưu vết nhiệt độ xuyên suốt để giải quyết tranh chấp giữa kho vận, vận chuyển và đối tác nhận hàng.",
  },
  {
    label: "Ứng phó biến cố vận hành đột xuất",
    detail:
      "Xử lý tình huống khẩn cấp phát sinh giữa phiên như sự cố thiết bị làm lạnh và điều phối quy trình cảnh báo kịp thời.",
  },
];

export const scenarioObjectives = [
  {
    label: "Giám sát nhiệt độ",
    baseline: "Ghi nhận thủ công",
    target: "Cảnh báo thời gian thực (IoT)",
    owner: "Khối Vận hành Kho lạnh",
  },
  {
    label: "Luồng tiếp nhận hàng",
    baseline: "Chờ kiểm đếm rời rạc",
    target: "Đồng bộ Cross-docking",
    owner: "Quản lý Trung tâm phân phối",
  },
  {
    label: "Truy xuất trách nhiệm",
    baseline: "Thiếu bằng chứng bàn giao",
    target: "Nhật ký số xuyên suốt",
    owner: "Khối Tuân thủ & Chất lượng",
  },
  {
    label: "Đặc tả hệ thống WMS",
    baseline: "Yêu cầu phân mảnh",
    target: "Hồ sơ BRD/SRS chuẩn BABOK®",
    owner: "Vai trò Business Analyst",
  },
];

export const scenarioOpenConflict = {
  topic: "Cân bằng giữa yêu cầu tốc độ xử lý kho, tiêu chuẩn bảo quản nghiêm ngặt và giới hạn ngân sách đầu tư hệ thống.",
};

export const workspacePoints = {
  learner: [
    "Thực hành trên BA-VES Desktop (Windows), bảo mật API Key cục bộ và đăng nhập Gmail",
    "Phỏng vấn tác tử AI đa vai trò và ứng phó sự kiện biến động trên nhiều miền nghiệp vụ",
    "Soạn thảo gói hồ sơ BA khổ A4 (BAP, BRD/SRS, RTM), Review Sprint và nộp bài nghiệm thu",
    "Xem Radar 6 vùng tri thức BABOK®, Ma trận hiệu chuẩn AI vs Chuyên gia & xuất PDF A4",
  ],
  instructor: [
    "Thiết kế kịch bản đa miền và gửi Hội đồng Chuyên gia kiểm duyệt trước khi phát hành",
    "Cấu hình hồ sơ tác tử AI, ranh giới tri thức ẩn và sự kiện động trong phiên mô phỏng",
    "Quản lý lớp học (Cohort), giao bài tập kịch bản theo lộ trình đào tạo",
    "Theo dõi bảng điểm hiệu chuẩn AI vs Chuyên gia và năng lực BABOK® của từng học viên",
  ],
} as const;

export const ecosystemRoles = [
  {
    badge: "Hội đồng Chuyên gia BA",
    title: "Thẩm định kịch bản, chấm hồ sơ & cố vấn 1-1",
    description:
      "Phê duyệt kịch bản trước khi ban hành lên thư viện, trực tiếp đánh giá hồ sơ BA của học viên theo Rubric chuẩn BABOK® và nhận lịch hẹn cố vấn chuyên sâu trên Web.",
  },
  {
    badge: "BA-VES Desktop cho Windows",
    title: "Bảo mật API Key cục bộ & Đồng bộ thời gian thực",
    description:
      "Môi trường ứng dụng Windows chuyên biệt cho Sinh viên: tự đăng ký hoặc đăng nhập Gmail, tách biệt API Key an toàn trên máy cá nhân và tự động đồng bộ dữ liệu.",
  },
] as const;
