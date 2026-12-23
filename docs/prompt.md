this app should use the following technologies and libraries: shadcn, tailwind, nextjs, mongodb, docker, and hugeicons.

 

 

I want to create my own alternative to hackmd, but selfhosted and open source. The functionality should be almost the same. a left sidebar with workspaces, searching, folders, tags and other links. The content area should be folders and "files" (the files being markdown editors). I've attatched screenshots of the most important parts. Please don't match the design per se, use the previously mentioned shadcn style.\
\
When opening a folder, you should be able to see more files in that folder. Right now, hackmd doesn't support sub sub folders, but backtick should. When you create a new file, it should open the file. On desktop it should open the split view by default, where on the left there should be a markdown-enabled code editor with auto complete, automatic indents, and so on. On the right should be the preview, beautifully represented. There should also be an editor only and preview only. There should be different buttons in the editor for undo/redo, bold, italics, strikethrough, headings, code and codeblocks, lists ordered and unordered, checkboxes, links, images, tables, sepeartors and comments. In the FUTURE i want to enable live collaboration, please don't add or implement this yet, just get it _ready_. When sharing, you should be able to share in different ways (view modes) and different permissions. The share link should be something like (EXAMPLE) "https://backtick.skxv.dev/s/my_file". You should also be able to "publish" pages for public indexing. I don't exactly know how hackmd works with this right now, but you should then be able to i guess host folders as websites? idk there should be comments on pages and stuff.

 

When first booting the app, the first thing that appears should be a "Create admin user" page. The admin user should have access to a special panel with statistics and management of the entire app like user management and invitation. The top of the sidebar should be a workspace (or "team") selector. You should be able to add different users to different workspaces to collaborate. Each user can create as many workspaces as they want and invite other users. Invitation happens through entering an email or searching for an already existing user.

 

please a similar "actions" system as the one described in "actions.md". Please also create your own API.md, which describes exactly how the app and paths and technology and EVERYTHING that might be useful in the future for other ais to work with this repository. You can see an example of this in "[API-example.md](http://API-example.md)".

 

Please update all the docker related files, so they work for this "backtick" app.\
\
Features right now:

- workspaces
- editor
- preview
- split view
- sharing
- publishing
- folders
- sub folders
- user management
- simple admin statistics
- user creation

 

features for later:

- live collaboration
- exporting
