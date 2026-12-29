import type { Category } from "./project";

export type Example = { name: string; category: Category; text: string };

/** Made-up requests. None of them comes from a real client. */
export const EXAMPLES: Example[] = [
  { name: "Bakery", category: "website", text: "Hi! I need a modern website for my bakery ASAP. It should have a home page, a menu and a contact page, and people should be able to order cakes. I'll send the photos. Budget is ₹15,000." },
  { name: "Clothing shop", category: "website", text: "Need an online store for our clothing brand.\n\nCustomers should be able to buy and pay online, etc.\nWe'll provide the logo, photos and text.\nBudget ₹60,000. Launch by 1 March 2027. Keep it simple and clean." },
  { name: "Gym app", category: "app", text: "Hey, can you make an app for my gym? Members should be able to book classes. I don't need a blog. Need it by next Friday, budget around 40k." },
  { name: "Dental clinic", category: "website", text: "We want a 5-page website for our dental clinic. Patients can book appointments. Maybe a live chat too. We will write the content. The site must be ready by 20 February." },
  { name: "Café logo", category: "design", text: "Looking for a logo for my cafe. Something classy but not too fancy. My budget is ₹8,000 and I need it by 5 February." },
  { name: "Restaurant (हिन्दी)", category: "website", text: "नमस्ते, मुझे अपने रेस्टोरेंट के लिए एक आधुनिक वेबसाइट चाहिए। फोटो मैं भेज दूंगा। बजट 20,000 रुपये है और जल्दी चाहिए।" },
  { name: "Homestay (ಕನ್ನಡ)", category: "website", text: "ನಮಸ್ಕಾರ, ನಮ್ಮ ಹೋಂಸ್ಟೇಗೆ ಒಂದು ಸುಂದರ ವೆಬ್‌ಸೈಟ್ ಬೇಕು. ಫೋಟೋಗಳನ್ನು ನಾವು ಕಳುಹಿಸುತ್ತೇವೆ. ಬಜೆಟ್ 25 ಸಾವಿರ ರೂಪಾಯಿ. 15 ಮಾರ್ಚ್ ಒಳಗೆ ಸಿದ್ಧವಾಗಬೇಕು." },
  { name: "Tuition centre (mixed)", category: "website", text: "Hi, mujhe tuition centre ke liye website chahiye with a home page and contact page. Photos main bhej dunga. Budget 12k hai, jaldi chahiye." },
];
export const EXAMPLE_REQUEST = EXAMPLES[0].text;
