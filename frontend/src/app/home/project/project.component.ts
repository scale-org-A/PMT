import { Component, OnInit } from '@angular/core';
import { FormGroup, FormControl, Validators, ReactiveFormsModule } from '@angular/forms';
import { NgbDropdownModule, NgbModal, NgbModalConfig, NgbNavModule } from '@ng-bootstrap/ng-bootstrap';
import { CommonModule } from '@angular/common';
import { TaskService } from '../../services/task.service';
import { ProjectService } from '../../services/project.service';
import { task } from '../../shared/enum';
import { ActivatedRoute } from '@angular/router';

interface Member {
  userId: number;
  email: string;
  name: string;
  role: string;
  status: string;
  joinedAt: string;
}

interface HistoryEntry {
  historyId: number;
  fieldName: string;
  oldValue: string;
  newValue: string;
  changeDescription: string;
  modifiedByEmail: string;
  modifiedAt: string;
}

@Component({
  selector: 'app-project',
  standalone: true,
  imports: [NgbDropdownModule, ReactiveFormsModule, CommonModule, NgbNavModule],
  templateUrl: './project.component.html',
  styleUrl: './project.component.css'
})
export class ProjectComponent implements OnInit {
  task: task[] = [];
  members: Member[] = [];
  taskHistory: HistoryEntry[] = [];
  activeTab = 1;
  
  taskForm = new FormGroup({
    taskName: new FormControl('', Validators.required),
    taskDescription: new FormControl('', Validators.required),
    taskStatus: new FormControl('TODO', Validators.required),
    priority: new FormControl('MEDIUM', Validators.required),
    taskDueDate: new FormControl(''),
    creatorEmail: new FormControl('', Validators.required)
  });

  inviteForm = new FormGroup({
    email: new FormControl('', [Validators.required, Validators.email]),
    role: new FormControl('MEMBER', Validators.required)
  });

  assignForm = new FormGroup({
    taskName: new FormControl('', Validators.required),
    userEmail: new FormControl('', Validators.required)
  });

  projectName: string = '';
  isEdit: boolean = false;
  currentTaskName: string = '';
  todo: task[] = [];
  progg: task[] = [];
  done: task[] = [];
  currentUserEmail: string = '';
  currentUserRole: string = '';

  constructor(
    config: NgbModalConfig,
    private modalService: NgbModal,
    private taskService: TaskService,
    private projectService: ProjectService,
    private route: ActivatedRoute
  ) {
    config.backdrop = 'static';
    config.keyboard = false;
    this.projectName = this.route.snapshot.params['id'];
    this.currentUserEmail = localStorage.getItem('user') || '';
  }

  ngOnInit() {
    console.log('=== PROJECT COMPONENT INIT ===');
    console.log('Current user email:', this.currentUserEmail);
    console.log('Project name:', this.projectName);
    
    // Initialiser les membres du projet d'abord
    this.projectService.initializeAllMembers().subscribe({
      next: (res: any) => {
        console.log('Members initialized:', res);
        this.loadData();
      },
      error: (err: any) => {
        console.warn('Init members error (may be expected):', err);
        this.loadData();
      }
    });
  }

  loadData() {
    this.getProjectMembers();
    this.getAllTasks();
  }

  getProjectMembers() {
    this.projectService.getProjectMembers(this.projectName).subscribe({
      next: (res: any) => {
        console.log('=== GET PROJECT MEMBERS ===');
        console.log('API Response:', res);
        this.members = res.data || [];
        console.log('Members loaded:', this.members.length);
        
        // Trouver le rôle de l'utilisateur actuel
        const currentMember = this.members.find(
          (m: Member) => m.email?.toLowerCase().trim() === this.currentUserEmail?.toLowerCase().trim()
        );
        
        if (currentMember) {
          this.currentUserRole = (currentMember.role || '').toUpperCase().trim();
          console.log('User found! Role:', this.currentUserRole);
        } else {
          console.log('User NOT found in members');
          // Fallback: Vérifier si l'utilisateur est le créateur du projet
          this.checkIfCreator();
        }
        
        console.log('=== PERMISSIONS ===');
        console.log('isAdmin():', this.isAdmin());
        console.log('canModify():', this.canModify());
        console.log('isObserver():', this.isObserver());
      },
      error: (err: any) => {
        console.error('Error loading members:', err);
        this.members = [];
        this.checkIfCreator();
      }
    });
  }

  checkIfCreator() {
    // Si pas trouvé dans les membres, vérifier si c'est le créateur du projet
    this.projectService.getProject(this.projectName).subscribe({
      next: (res: any) => {
        console.log('Project details:', res);
        // Le créateur du projet a tous les droits
        // On ne peut pas comparer directement l'email car taskCreatedBy est un ID
        // Donc on met MEMBER par défaut si pas trouvé
        this.currentUserRole = 'MEMBER';
        console.log('Fallback role set to MEMBER');
      },
      error: (err: any) => {
        console.error('Error getting project:', err);
        this.currentUserRole = 'MEMBER';
      }
    });
  }

  // ========== MÉTHODES DE PERMISSIONS ==========

  isAdmin(): boolean {
    const role = (this.currentUserRole || '').toUpperCase().trim();
    const result = role === 'ADMIN';
    return result;
  }

  canModify(): boolean {
    const role = (this.currentUserRole || '').toUpperCase().trim();
    const result = role === 'ADMIN' || role === 'MEMBER';
    return result;
  }

  isObserver(): boolean {
    const role = (this.currentUserRole || '').toUpperCase().trim();
    return role === 'OBSERVER';
  }

  canDelete(): boolean {
    return this.isAdmin();
  }

  // ========== MODALS ==========

  openTaskModal(content: any, isEdit: boolean, task?: task) {
    if (!this.canModify()) {
      alert('You do not have permission to create/edit tasks');
      return;
    }
    this.taskForm.reset();
    this.isEdit = false;
    if (isEdit && task) {
      this.currentTaskName = task.taskName;
      this.taskForm.get('taskName')?.setValue(task.taskName);
      this.taskForm.get('taskDescription')?.setValue(task.taskDescription);
      this.taskForm.get('taskStatus')?.setValue(task.taskStatus);
      this.taskForm.get('priority')?.setValue(task.priority || 'MEDIUM');
      this.taskForm.get('taskDueDate')?.setValue(task.taskDueDate || '');
      this.taskForm.get('creatorEmail')?.setValue(this.currentUserEmail);
      this.isEdit = true;
    } else {
      this.taskForm.get('creatorEmail')?.setValue(this.currentUserEmail);
      this.taskForm.patchValue({ taskStatus: 'TODO', priority: 'MEDIUM' });
    }
    this.modalService.open(content, { size: 'lg' });
  }

  openInviteModal(content: any) {
    if (!this.isAdmin()) {
      alert('Only admins can invite members');
      return;
    }
    this.inviteForm.reset();
    this.inviteForm.patchValue({ role: 'MEMBER' });
    this.modalService.open(content);
  }

  openAssignModal(content: any, task: task) {
    if (!this.canModify()) {
      alert('You do not have permission to assign tasks');
      return;
    }
    this.assignForm.reset();
    this.assignForm.get('taskName')?.setValue(task.taskName);
    this.modalService.open(content);
  }

  openHistoryModal(content: any, task: task) {
    this.taskService.getTaskHistory(task.taskName).subscribe({
      next: (res: any) => {
        this.taskHistory = res.data?.history || res.data || [];
        this.modalService.open(content, { size: 'lg' });
      },
      error: (err: any) => {
        this.taskHistory = [];
        this.modalService.open(content, { size: 'lg' });
      }
    });
  }

  // ========== TÂCHES ==========

  saveTask() {
    if (this.isEdit) {
      this.updateTask();
    } else {
      this.createTask();
    }
  }

  createTask() {
    if (this.taskForm.invalid) return;
    const form: task = {
      taskName: this.taskForm.value.taskName ?? '',
      taskDescription: this.taskForm.value.taskDescription ?? '',
      taskStatus: this.taskForm.value.taskStatus ?? 'TODO',
      priority: this.taskForm.value.priority ?? 'MEDIUM',
      taskDueDate: this.taskForm.value.taskDueDate ?? '',
      creatorEmail: this.taskForm.value.creatorEmail ?? '',
      projectName: this.projectName
    };
    this.taskService.createTask(form).subscribe({
      next: (res: any) => {
        this.getAllTasks();
        this.modalService.dismissAll();
      },
      error: (err: any) => {
        alert('Error: ' + (err.error?.responseDesc || 'Failed to create task'));
      }
    });
  }

  updateTask() {
    if (this.taskForm.invalid) return;
    const form: task = {
      taskName: this.taskForm.value.taskName ?? '',
      taskDescription: this.taskForm.value.taskDescription ?? '',
      taskStatus: this.taskForm.value.taskStatus ?? '',
      priority: this.taskForm.value.priority ?? 'MEDIUM',
      taskDueDate: this.taskForm.value.taskDueDate ?? '',
      creatorEmail: this.taskForm.value.creatorEmail ?? '',
      projectName: this.projectName
    };
    this.taskService.updateTask(this.currentTaskName, form).subscribe({
      next: (res: any) => {
        this.getAllTasks();
        this.isEdit = false;
        this.modalService.dismissAll();
      },
      error: (err: any) => {
        alert('Error: ' + (err.error?.responseDesc || 'Failed to update task'));
      }
    });
  }

  deleteTask(taskName: string) {
    if (!this.isAdmin()) {
      alert('Only admins can delete tasks');
      return;
    }
    if (confirm('Are you sure you want to delete this task?')) {
      this.taskService.deleteTask(taskName).subscribe({
        next: (res: any) => this.getAllTasks(),
        error: (err: any) => alert('Error: ' + (err.error?.responseDesc || 'Failed'))
      });
    }
  }

  getAllTasks() {
    this.taskService.getTasksInProject(this.projectName).subscribe({
      next: (res: any) => {
        this.task = res.data || [];
        this.todo = this.task.filter(t => t.taskStatus === 'TODO');
        this.progg = this.task.filter(t => t.taskStatus === 'IN_PROGRESS');
        this.done = this.task.filter(t => t.taskStatus === 'DONE');
      },
      error: (err: any) => {
        this.task = [];
        this.todo = [];
        this.progg = [];
        this.done = [];
      }
    });
  }

  // ========== MEMBRES ==========

  inviteMember() {
    if (!this.isAdmin()) {
      alert('Only admins can invite members');
      return;
    }
    if (this.inviteForm.invalid) return;
    const email = this.inviteForm.value.email ?? '';
    const role = this.inviteForm.value.role ?? 'MEMBER';
    
    this.projectService.inviteMember(email, this.projectName, role, this.currentUserEmail).subscribe({
      next: (res: any) => {
        alert('Invitation sent successfully!');
        this.getProjectMembers();
        this.modalService.dismissAll();
      },
      error: (err: any) => {
        alert('Error: ' + (err.error?.responseDesc || 'Failed'));
      }
    });
  }

  updateMemberRole(email: string, newRole: string) {
    if (!this.isAdmin()) {
      alert('Only admins can update roles');
      return;
    }
    this.projectService.updateMemberRole(email, this.projectName, newRole).subscribe({
      next: (res: any) => this.getProjectMembers(),
      error: (err: any) => alert('Error: ' + (err.error?.responseDesc || 'Failed'))
    });
  }

  removeMember(email: string) {
    if (!this.isAdmin()) {
      alert('Only admins can remove members');
      return;
    }
    if (confirm('Remove this member?')) {
      this.projectService.removeMember(email, this.projectName).subscribe({
        next: (res: any) => this.getProjectMembers(),
        error: (err: any) => alert('Error: ' + (err.error?.responseDesc || 'Failed'))
      });
    }
  }

  assignTask() {
    if (!this.canModify()) {
      alert('You do not have permission');
      return;
    }
    if (this.assignForm.invalid) return;
    const taskName = this.assignForm.value.taskName ?? '';
    const userEmail = this.assignForm.value.userEmail ?? '';
    
    this.taskService.assignTask(taskName, userEmail, this.currentUserEmail).subscribe({
      next: (res: any) => {
        alert('Task assigned!');
        this.modalService.dismissAll();
      },
      error: (err: any) => {
        alert('Error: ' + (err.error?.responseDesc || 'Failed'));
      }
    });
  }

  // ========== HELPERS ==========

  getAcceptedMembers(): Member[] {
    return this.members.filter(m => m.status === 'accepted');
  }

  getAllMembers(): Member[] {
    return this.members;
  }

  getPriorityClass(priority: string | undefined): string {
    switch ((priority || 'MEDIUM').toUpperCase()) {
      case 'CRITICAL': return 'bg-danger';
      case 'HIGH': return 'bg-warning text-dark';
      case 'MEDIUM': return 'bg-info';
      case 'LOW': return 'bg-secondary';
      default: return 'bg-info';
    }
  }

  getRoleClass(role: string): string {
    switch ((role || '').toUpperCase()) {
      case 'ADMIN': return 'bg-primary';
      case 'MEMBER': return 'bg-success';
      case 'OBSERVER': return 'bg-secondary';
      default: return 'bg-secondary';
    }
  }

  getStatusClass(status: string): string {
    return status === 'accepted' ? 'bg-success' : 'bg-warning text-dark';
  }
}