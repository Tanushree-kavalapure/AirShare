/* DEMO DATA ONLY. Nothing here comes from a real network.
   Replace each collection with Flask / Flask-SocketIO responses later. */
window.AirShare = window.AirShare || {};
window.AirShare.mock = {
  session: { host: "Studio Laptop", address: "http://192.168.1.5:5000", duration: "1h 42m", started: "6:10 PM" },

  devices: [
    { id: "d1", name: "Studio Laptop", user: "Host", type: "Laptop", ip: "192.168.1.5", online: true, lastActive: "Now", host: true },
    { id: "d2", name: "Priya's Phone", user: "Priya Nair", type: "Smartphone", ip: "192.168.1.12", online: true, lastActive: "Now" },
    { id: "d3", name: "Design Tablet", user: "Marcus Lee", type: "Tablet", ip: "192.168.1.18", online: true, lastActive: "2 min ago" },
    { id: "d4", name: "Lab Desktop", user: "Aisha Khan", type: "Desktop", ip: "192.168.1.21", online: true, lastActive: "6 min ago" },
    { id: "d5", name: "Travel Notebook", user: "Daniel Ortiz", type: "Laptop", ip: "192.168.1.27", online: false, lastActive: "48 min ago" }
  ],

  activity: [
    { icon: "smartphone", title: "Device connected", detail: "Priya's Phone joined the session", time: "7:48 PM" },
    { icon: "download", title: "File received", detail: "floorplan-v3.pdf from Marcus Lee", time: "7:41 PM" },
    { icon: "send", title: "Message sent", detail: "To Everyone: “Slides are up.”", time: "7:35 PM" },
    { icon: "checkCircle", title: "Transfer completed", detail: "demo-recording.mp4 to Lab Desktop", time: "7:22 PM" }
  ],

  conversations: [
    { id: "c1", type: "group", name: "Everyone", members: ["You", "Priya Nair", "Marcus Lee", "Aisha Khan", "Daniel Ortiz"], unread: 2, messages: [
      { from: "Marcus Lee", text: "I added the updated floorplan to File Sharing.", time: "7:31 PM" },
      { from: "me", text: "Slides are up. Grab them before the review.", time: "7:35 PM" },
      { from: "Priya Nair", text: "Got them on my phone, thanks.", time: "7:44 PM" },
      { from: "Aisha Khan", text: "Downloading on the lab machine now.", time: "7:46 PM" }
    ] },
    { id: "c2", type: "private", name: "Priya Nair", device: "Priya's Phone", members: ["You", "Priya Nair"], unread: 1, messages: [
      { from: "me", text: "Can you send the photos from this afternoon?", time: "7:12 PM" },
      { from: "Priya Nair", text: "Sending them in a minute.", time: "7:15 PM" }
    ] },
    { id: "c3", type: "private", name: "Marcus Lee", device: "Design Tablet", members: ["You", "Marcus Lee"], unread: 0, messages: [
      { from: "Marcus Lee", text: "Is the export size limit still 500 MB?", time: "6:52 PM" },
      { from: "me", text: "Yes, that's the current setting.", time: "6:54 PM" }
    ] },
    { id: "c4", type: "group", name: "Design Review", members: ["You", "Marcus Lee", "Priya Nair"], unread: 0, messages: [
      { from: "Priya Nair", text: "Review starts at 8.", time: "6:30 PM" }
    ] }
  ],

  files: [
    { name: "floorplan-v3.pdf", by: "Marcus Lee", with: "Everyone", size: 4404019, date: "Today, 7:41 PM", status: "Available" },
    { name: "review-slides.pptx", by: "You", with: "Everyone", size: 12897485, date: "Today, 7:34 PM", status: "Available" },
    { name: "demo-recording.mp4", by: "You", with: "Lab Desktop", size: 186646528, date: "Today, 7:22 PM", status: "Delivered" },
    { name: "site-photo.jpg", by: "Priya Nair", with: "You", size: 3250585, date: "Today, 7:16 PM", status: "Available" },
    { name: "budget-q4.xlsx", by: "Aisha Khan", with: "Everyone", size: 98304, date: "Today, 6:58 PM", status: "Available" },
    { name: "meeting-notes.docx", by: "Daniel Ortiz", with: "Everyone", size: 45056, date: "Today, 6:40 PM", status: "Available" },
    { name: "assets-export.zip", by: "Marcus Lee", with: "You", size: 61865984, date: "Today, 6:25 PM", status: "Expired" }
  ],

  history: [
    { file: "floorplan-v3.pdf", direction: "Received", device: "Design Tablet", size: 4404019, date: "Today, 7:41 PM", ok: true },
    { file: "review-slides.pptx", direction: "Sent", device: "Priya's Phone", size: 12897485, date: "Today, 7:34 PM", ok: true },
    { file: "demo-recording.mp4", direction: "Sent", device: "Lab Desktop", size: 186646528, date: "Today, 7:22 PM", ok: true },
    { file: "site-photo.jpg", direction: "Received", device: "Priya's Phone", size: 3250585, date: "Today, 7:16 PM", ok: true },
    { file: "raw-footage.mov", direction: "Sent", device: "Travel Notebook", size: 402653184, date: "Today, 7:03 PM", ok: false, reason: "Device went offline" },
    { file: "budget-q4.xlsx", direction: "Received", device: "Lab Desktop", size: 98304, date: "Today, 6:58 PM", ok: true },
    { file: "meeting-notes.docx", direction: "Received", device: "Travel Notebook", size: 45056, date: "Today, 6:40 PM", ok: true },
    { file: "assets-export.zip", direction: "Received", device: "Design Tablet", size: 61865984, date: "Today, 6:25 PM", ok: true },
    { file: "contacts.csv", direction: "Sent", device: "Lab Desktop", size: 18432, date: "Today, 6:19 PM", ok: false, reason: "Cancelled by recipient" }
  ]
};
