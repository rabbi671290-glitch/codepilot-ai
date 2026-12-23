console.log("CodePilot AI is ready!");

const chatForm = document.getElementById("chatForm");

if (chatForm) {
  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    console.log("Chat submitted");
  });
}
